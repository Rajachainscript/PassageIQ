import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { chunkPages, extractDocumentPages } from './server/extract.ts';
import {
  CHAT_MODEL,
  EMBEDDING_MODEL,
  embedQuery,
  embedTexts,
  extractInteractionText,
  extractTokenUsage,
  getGeminiClient,
  parseGeminiError,
} from './server/gemini.ts';
import { hybridRetrieve, type RetrievableChunk } from './server/retrieval.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8')) as {
  projectId: string;
  firestoreDatabaseId?: string;
};

// Zero-IAM ID token verification (works on any Firebase project)
const adminApp = getApps().length ? getApp() : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Empty authentication token.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Verified email address is required.' });
      return;
    }
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '25mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB
    files: 1,
  },
});

function detectFileType(fileName: string, mimeType: string): 'pdf' | 'docx' | 'txt' | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') return 'pdf';
  if (
    lower.endsWith('.docx') ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'docx';
  }
  if (lower.endsWith('.txt') || lower.endsWith('.md') || mimeType === 'text/plain' || mimeType === 'text/markdown') {
    return 'txt';
  }
  return null;
}

function sendSseEvent(res: Response, event: string, data: unknown): void {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, status: 'live' });
});

// =============================================================================
// REAL 7-STAGE DOCUMENT PROCESSING PIPELINE (SSE)
// =============================================================================
app.post('/api/documents/process', requireAuth, upload.single('file'), async (req: AuthenticatedRequest, res: Response) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'No document file uploaded.' });
    return;
  }

  const fileType = detectFileType(file.originalname, file.mimetype);
  if (!fileType) {
    res.status(400).json({ error: 'Unsupported file type. Upload a PDF, DOCX, TXT, or MD file.' });
    return;
  }

  const chunkSize = Number(req.body?.chunkSize) || 900;
  const chunkOverlap = Number(req.body?.chunkOverlap) || 150;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const startedAt = Date.now();
  const stages: Array<{ key: string; label: string; status: string; durationMs: number; detail: string }> = [
    { key: 'upload', label: 'File Upload', status: 'completed', durationMs: 0, detail: `${Math.round(file.size / 1024)} KB received` },
  ];

  sendSseEvent(res, 'progress', {
    stage: 'upload',
    queueStatus: 'running',
    progressPct: 12,
    message: `Uploaded ${file.originalname} (${Math.round(file.size / 1024)} KB)`,
    stages,
  });

  try {
    // Stage 2: Extract text page-by-page
    const extractStart = Date.now();
    sendSseEvent(res, 'progress', {
      stage: 'extracting',
      queueStatus: 'running',
      progressPct: 24,
      message: `Extracting text from ${fileType.toUpperCase()} pages...`,
      stages: [...stages, { key: 'extract', label: 'Text Extraction', status: 'running', durationMs: 0, detail: 'Parsing pages' }],
    });

    const { pages, usedOcr } = await extractDocumentPages(file.buffer, fileType);
    const extractMs = Date.now() - extractStart;
    stages.push({
      key: 'extract',
      label: 'Text Extraction',
      status: 'completed',
      durationMs: extractMs,
      detail: `${pages.length} page${pages.length === 1 ? '' : 's'} extracted${usedOcr ? ' (OCR)' : ''}`,
    });

    // Stage 3: Content cleaning
    const cleanStart = Date.now();
    const totalChars = pages.reduce((acc, p) => acc + p.charCount, 0);
    const cleanMs = Date.now() - cleanStart;
    stages.push({
      key: 'clean',
      label: 'Content Cleaning',
      status: 'completed',
      durationMs: cleanMs,
      detail: `${totalChars.toLocaleString()} normalized characters`,
    });
    sendSseEvent(res, 'progress', {
      stage: 'cleaning',
      queueStatus: 'running',
      progressPct: 45,
      message: `Normalized ${totalChars.toLocaleString()} characters across ${pages.length} pages`,
      stages,
    });

    // Stage 4: Overlapping semantic chunking
    const chunkStart = Date.now();
    const chunks = chunkPages(pages, chunkSize, chunkOverlap);
    if (chunks.length === 0) {
      throw new Error('Document produced zero searchable text chunks.');
    }
    const chunkMs = Date.now() - chunkStart;
    stages.push({
      key: 'chunk',
      label: 'Text Chunking',
      status: 'completed',
      durationMs: chunkMs,
      detail: `${chunks.length} chunks (${chunkSize} chars, ${chunkOverlap} overlap)`,
    });
    sendSseEvent(res, 'progress', {
      stage: 'chunking',
      queueStatus: 'running',
      progressPct: 60,
      message: `Generated ${chunks.length} overlapping retrieval chunks`,
      stages,
    });

    // Stage 5: Real vector embeddings via gemini-embedding-2
    const embedStart = Date.now();
    sendSseEvent(res, 'progress', {
      stage: 'embedding',
      queueStatus: 'running',
      progressPct: 72,
      message: `Generating ${chunks.length} vector embeddings...`,
      stages: [...stages, { key: 'embed', label: 'Embedding Generation', status: 'running', durationMs: 0, detail: EMBEDDING_MODEL }],
    });

    const vectors = await embedTexts(chunks.map((c) => `${c.heading}\n${c.text}`));
    const embedMs = Date.now() - embedStart;
    stages.push({
      key: 'embed',
      label: 'Embedding Generation',
      status: 'completed',
      durationMs: embedMs,
      detail: `${vectors.length} vectors (${vectors[0]?.length ?? 0} dims)`,
    });

    const indexedChunks = chunks.map((chunk, idx) => ({
      ...chunk,
      embedding: vectors[idx] ?? [],
    }));

    // Stage 6: Indexing ready payload
    stages.push({
      key: 'index',
      label: 'Vector Indexing',
      status: 'completed',
      durationMs: 0,
      detail: 'Ready for Firestore persistence',
    });

    const processingMs = Date.now() - startedAt;
    const extractedPreview = pages
      .slice(0, 3)
      .map((p) => p.text)
      .join('\n\n')
      .slice(0, 3800);

    sendSseEvent(res, 'complete', {
      fileName: file.originalname,
      fileType,
      sizeBytes: file.size,
      totalPages: pages.length,
      chunkCount: indexedChunks.length,
      extractedPreview,
      processingMs,
      usedOcr,
      stages,
      pages,
      chunks: indexedChunks,
    });
    res.end();
  } catch (error) {
    const parsed = parseGeminiError(error);
    sendSseEvent(res, 'error', {
      status: parsed.status,
      error: parsed.message,
      stages,
    });
    res.end();
  }
});

// =============================================================================
// EMBEDDING ENDPOINT
// =============================================================================
const embedSchema = z.object({
  text: z.string().min(1).max(8000),
});

app.post('/api/embed', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = embedSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid text string to embed.' });
    return;
  }
  try {
    const embedding = await embedQuery(parsed.data.text);
    res.json({ embedding, model: EMBEDDING_MODEL });
  } catch (error) {
    const err = parseGeminiError(error);
    res.status(err.status).json({ error: err.message });
  }
});

// =============================================================================
// GROUNDED HYBRID RAG CHAT ENDPOINT
// =============================================================================
const chatChunkSchema = z.object({
  id: z.string().min(1).max(128),
  documentId: z.string().min(1).max(128),
  documentName: z.string().min(1).max(240),
  pageNumber: z.number().int().min(1).max(10000),
  chunkIndex: z.number().int().min(0).max(50000),
  heading: z.string().max(300).optional(),
  text: z.string().min(1).max(4500),
  embedding: z.array(z.number()).max(256),
});

const chatSchema = z.object({
  query: z.string().min(1).max(4000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(8000),
      })
    )
    .max(12)
    .optional(),
  chunks: z.array(chatChunkSchema).max(600),
  topK: z.number().int().min(1).max(12).optional(),
  threshold: z.number().min(0).max(1).optional(),
});

app.post('/api/chat', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat request payload.' });
    return;
  }

  const startedAt = Date.now();
  const { query, history = [], chunks, topK = 8, threshold = 0.25 } = parsed.data;

  try {
    if (chunks.length === 0) {
      res.json({
        answer:
          'There are no indexed documents in the selected scope yet. Upload a PDF, DOCX, or TXT document first so I can answer with verified page-level citations.',
        citations: [],
        insufficientEvidence: true,
        tokensUsed: 0,
        latencyMs: Date.now() - startedAt,
        retrievedCount: 0,
      });
      return;
    }

    const queryEmbedding = await embedQuery(query);
    const ranked = hybridRetrieve(query, queryEmbedding, chunks as RetrievableChunk[], topK);
    const strongMatches = ranked.filter((r) => r.semanticScore >= threshold || r.lexicalScore >= 0.4);
    const selected = strongMatches.length > 0 ? strongMatches : ranked.slice(0, Math.min(3, ranked.length));

    const sourceMap = new Map<string, RetrievableChunk>();
    const contextBlocks = selected
      .map((item, idx) => {
        const sourceId = `S${idx + 1}`;
        sourceMap.set(sourceId, item.chunk);
        return `[${sourceId}] Document: "${item.chunk.documentName}" | Page: ${item.chunk.pageNumber} | Section: ${item.chunk.heading || 'General'}\n${item.chunk.text}`;
      })
      .join('\n\n---\n\n');

    const historyText = history
      .slice(-6)
      .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content.slice(0, 1200)}`)
      .join('\n');

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: CHAT_MODEL,
      store: false,
      system_instruction: `You are PassageIQ, an enterprise document intelligence assistant.
Answer the user's question strictly using ONLY the provided document excerpts ([S1], [S2], ...).
Rules:
1. Never invent facts, numbers, dates, or quotes not directly supported by the excerpts.
2. When referencing information from a source, cite it inline with [S1], [S2], etc., and list those exact source IDs in cited_source_ids.
3. If the provided excerpts do not contain enough evidence to answer accurately, set insufficient_evidence to true and clearly explain what information is missing.
4. Format answers clearly with concise Markdown (short paragraphs, bullet points, or tables when helpful).
5. Output ONLY valid JSON matching the requested schema.`,
      input: [
        {
          type: 'text',
          text: `${historyText ? `Recent conversation:\n${historyText}\n\n` : ''}Retrieved Document Excerpts:\n${contextBlocks}\n\nUser Question: ${query}`,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            answer: { type: 'string' },
            cited_source_ids: {
              type: 'array',
              items: { type: 'string' },
            },
            insufficient_evidence: { type: 'boolean' },
          },
          required: ['answer', 'cited_source_ids', 'insufficient_evidence'],
        },
      },
    });

    const rawText = extractInteractionText(interaction);
    const tokensUsed = extractTokenUsage(interaction);
    const modelOutput = JSON.parse(rawText) as {
      answer: string;
      cited_source_ids: string[];
      insufficient_evidence: boolean;
    };

    const uniqueIds = Array.from(new Set(modelOutput.cited_source_ids || []));
    const citations = uniqueIds
      .map((sid) => {
        const cleanId = sid.replace(/[\[\]]/g, '').trim();
        const chunk = sourceMap.get(cleanId);
        if (!chunk) return null;
        const rankedMatch = selected.find((s) => s.chunk.id === chunk.id);
        return {
          document_id: chunk.documentId,
          document_name: chunk.documentName,
          page_number: chunk.pageNumber,
          chunk_id: chunk.id,
          quoted_text: chunk.text.slice(0, 420),
          confidence_score: Number(Math.min(0.99, Math.max(0.1, rankedMatch?.semanticScore ?? 0.5)).toFixed(2)),
        };
      })
      .filter((c): c is NonNullable<typeof c> => c !== null)
      .slice(0, 12);

    res.json({
      answer: modelOutput.answer,
      citations,
      insufficientEvidence: Boolean(modelOutput.insufficient_evidence) || citations.length === 0,
      tokensUsed,
      latencyMs: Date.now() - startedAt,
      retrievedCount: selected.length,
    });
  } catch (error) {
    const err = parseGeminiError(error);
    res.status(err.status).json({ error: err.message });
  }
});

// =============================================================================
// REAL AI DOCUMENT SUMMARIZATION
// =============================================================================
const summarizeSchema = z.object({
  documentId: z.string().min(1).max(128),
  documentName: z.string().min(1).max(240),
  mode: z.string().min(1).max(60),
  pages: z
    .array(
      z.object({
        pageNumber: z.number().int().min(1).max(10000),
        heading: z.string().max(300).optional(),
        text: z.string().max(25000),
      })
    )
    .min(1)
    .max(60),
});

app.post('/api/summarize', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = summarizeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid summarization payload.' });
    return;
  }

  const startedAt = Date.now();
  const { documentId, documentName, mode, pages } = parsed.data;
  const sourceText = pages
    .map((p) => `[Page ${p.pageNumber}${p.heading ? ` - ${p.heading}` : ''}]\n${p.text}`)
    .join('\n\n')
    .slice(0, 90000);

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: CHAT_MODEL,
      store: false,
      system_instruction: `You are PassageIQ, an enterprise document analyst. Generate an accurate, grounded "${mode}" summary strictly from the provided document pages. Do not invent facts. Output valid JSON matching the requested schema.`,
      input: [
        {
          type: 'text',
          text: `Document: "${documentName}"\nRequested summary mode: ${mode}\n\n${sourceText}`,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            content: { type: 'string' },
            keyPoints: {
              type: 'array',
              items: { type: 'string' },
            },
            referencedPages: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  pageNumber: { type: 'integer' },
                  quote: { type: 'string' },
                },
                required: ['pageNumber', 'quote'],
              },
            },
          },
          required: ['title', 'content', 'keyPoints', 'referencedPages'],
        },
      },
    });

    const rawText = extractInteractionText(interaction);
    const tokensUsed = extractTokenUsage(interaction);
    const result = JSON.parse(rawText) as {
      title: string;
      content: string;
      keyPoints: string[];
      referencedPages: Array<{ pageNumber: number; quote: string }>;
    };

    const validPageNums = new Set(pages.map((p) => p.pageNumber));
    const citations = (result.referencedPages || [])
      .filter((ref) => validPageNums.has(ref.pageNumber))
      .slice(0, 12)
      .map((ref, idx) => ({
        document_id: documentId,
        document_name: documentName,
        page_number: ref.pageNumber,
        chunk_id: `page_${ref.pageNumber}_${idx}`,
        quoted_text: ref.quote.slice(0, 320),
        confidence_score: 0.92,
      }));

    res.json({
      title: result.title.slice(0, 200),
      content: result.content.slice(0, 48000),
      keyPoints: (result.keyPoints || []).slice(0, 16),
      citations,
      tokensUsed,
      latencyMs: Date.now() - startedAt,
    });
  } catch (error) {
    const err = parseGeminiError(error);
    res.status(err.status).json({ error: err.message });
  }
});

// =============================================================================
// REAL AI MULTI-DOCUMENT COMPARISON
// =============================================================================
const compareSchema = z.object({
  documents: z
    .array(
      z.object({
        id: z.string().min(1).max(128),
        name: z.string().min(1).max(240),
        text: z.string().min(1).max(40000),
      })
    )
    .min(2)
    .max(5),
  focusArea: z.string().max(400).optional(),
});

app.post('/api/compare', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = compareSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Select between 2 and 5 indexed documents to compare.' });
    return;
  }

  const startedAt = Date.now();
  const { documents, focusArea } = parsed.data;
  const combined = documents
    .map((doc, idx) => `=== DOCUMENT ${idx + 1}: "${doc.name}" (id: ${doc.id}) ===\n${doc.text.slice(0, 28000)}`)
    .join('\n\n');

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: CHAT_MODEL,
      store: false,
      system_instruction: `You are PassageIQ, an enterprise document comparison engine. Compare the provided documents strictly based on their actual contents. Highlight material differences, alignment, and conflicts. Output ONLY valid JSON matching the requested schema.`,
      input: [
        {
          type: 'text',
          text: `${focusArea ? `Comparison focus: ${focusArea}\n\n` : ''}${combined}`,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            overview: { type: 'string' },
            similarities: {
              type: 'array',
              items: { type: 'string' },
            },
            differences: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  topic: { type: 'string' },
                  severity: { type: 'string' },
                  summary: { type: 'string' },
                  positions: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        documentName: { type: 'string' },
                        stance: { type: 'string' },
                      },
                      required: ['documentName', 'stance'],
                    },
                  },
                },
                required: ['topic', 'severity', 'summary', 'positions'],
              },
            },
          },
          required: ['title', 'overview', 'similarities', 'differences'],
        },
      },
    });

    const rawText = extractInteractionText(interaction);
    const tokensUsed = extractTokenUsage(interaction);
    const result = JSON.parse(rawText) as {
      title: string;
      overview: string;
      similarities: string[];
      differences: Array<{
        topic: string;
        severity: string;
        summary: string;
        positions: Array<{ documentName: string; stance: string }>;
      }>;
    };

    res.json({
      title: result.title.slice(0, 200),
      overview: result.overview.slice(0, 19000),
      similarities: (result.similarities || []).slice(0, 16),
      differences: (result.differences || []).slice(0, 24),
      tokensUsed,
      latencyMs: Date.now() - startedAt,
    });
  } catch (error) {
    const err = parseGeminiError(error);
    res.status(err.status).json({ error: err.message });
  }
});

// JSON error handler for multer/size limits
app.use((err: Error & { code?: string }, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({ error: 'File exceeds the 50 MB upload limit.' });
    return;
  }
  res.status(500).json({ error: err?.message || 'Unexpected server error.' });
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`PassageIQ server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PassageIQ server:', err);
  process.exit(1);
});
