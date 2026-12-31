// server.ts
import "dotenv/config";
import express from "express";
import { getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import fs from "fs";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import { z } from "zod";

// server/extract.ts
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

// server/gemini.ts
import { GoogleGenAI } from "@google/genai";
var CHAT_MODEL = "gemini-helium";
var EMBEDDING_MODEL = "gemini-embedding-2";
var EMBEDDING_DIMENSIONS = 256;
var cachedClient = null;
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    const err = new Error("Server AI credentials are not configured. Set GEMINI_API_KEY in environment secrets.");
    err.status = 500;
    throw err;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  return cachedClient;
}
function normalizeVector(values) {
  const clipped = values.slice(0, EMBEDDING_DIMENSIONS);
  let norm = 0;
  for (const v of clipped) norm += v * v;
  norm = Math.sqrt(norm);
  if (!Number.isFinite(norm) || norm === 0) return clipped.map(() => 0);
  return clipped.map((v) => Number((v / norm).toFixed(6)));
}
async function embedTexts(texts) {
  if (texts.length === 0) return [];
  const ai = getGeminiClient();
  const batchSize = 20;
  const results = [];
  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize).map((t) => t.slice(0, 8e3));
    const response = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: batch,
      config: {
        outputDimensionality: EMBEDDING_DIMENSIONS
      }
    });
    const embeddings = response.embeddings;
    if (Array.isArray(embeddings) && embeddings.length === batch.length) {
      for (const item of embeddings) {
        results.push(normalizeVector(item.values ?? []));
      }
    } else if (batch.length === 1 && response.embedding?.values) {
      results.push(normalizeVector(response.embedding.values));
    } else {
      throw new Error("Embedding service returned an unexpected vector count.");
    }
  }
  return results;
}
async function embedQuery(text) {
  const [vec] = await embedTexts([text]);
  if (!vec || vec.length === 0) {
    throw new Error("Failed to generate query embedding.");
  }
  return vec;
}
function extractInteractionText(interaction) {
  const obj = interaction;
  if (typeof obj?.output_text === "string" && obj.output_text.trim().length > 0) {
    return obj.output_text;
  }
  if (Array.isArray(obj?.outputs)) {
    for (const out of obj.outputs) {
      if (typeof out?.text === "string" && out.text.trim().length > 0) return out.text;
      if (Array.isArray(out?.content)) {
        const joined = out.content.map((c) => c?.text ?? "").join("").trim();
        if (joined) return joined;
      }
    }
  }
  return "";
}
function extractTokenUsage(interaction) {
  const usage = interaction?.usage;
  if (!usage) return 0;
  if (typeof usage.total_tokens === "number" && usage.total_tokens >= 0) return Math.round(usage.total_tokens);
  const input = typeof usage.input_tokens === "number" ? usage.input_tokens : 0;
  const output = typeof usage.output_tokens === "number" ? usage.output_tokens : 0;
  return Math.round(input + output);
}
function parseGeminiError(error) {
  const err = error;
  const rawMessage = err?.message || "Unexpected AI service error.";
  const status = Number(err?.status || err?.code || 0);
  if (status === 400 || rawMessage.toLowerCase().includes("api key")) {
    return { status: 400, message: rawMessage };
  }
  if (status === 401) {
    return { status: 401, message: "AI service authentication failed." };
  }
  if (status === 403) {
    return { status: 403, message: "Access to the AI model was denied." };
  }
  if (status === 429) {
    return { status: 429, message: "AI rate limit reached. Please retry in a moment." };
  }
  return { status: status >= 400 && status < 600 ? status : 500, message: rawMessage };
}

// server/extract.ts
function cleanText(raw) {
  return raw.replace(/\u0000/g, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ").trim();
}
function detectHeading(text, fallback) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  for (const line of lines.slice(0, 4)) {
    if (line.length >= 3 && line.length <= 120 && !line.endsWith(".") && !line.endsWith(",")) {
      return line.replace(/^#+\s*/, "");
    }
  }
  return fallback;
}
function splitLongTextIntoPages(text, targetChars = 2600) {
  const cleaned = cleanText(text);
  if (!cleaned) return [];
  const paragraphs = cleaned.split(/\n\n+/);
  const pages = [];
  let buffer = "";
  let pageNumber = 1;
  for (const para of paragraphs) {
    const candidate = buffer ? `${buffer}

${para}` : para;
    if (candidate.length > targetChars && buffer.length > 0) {
      const sliced = buffer.slice(0, 78e3);
      pages.push({
        pageNumber,
        heading: detectHeading(sliced, `Section ${pageNumber}`),
        text: sliced,
        charCount: sliced.length
      });
      pageNumber += 1;
      buffer = para;
    } else {
      buffer = candidate;
    }
  }
  if (buffer.trim()) {
    const sliced = buffer.trim().slice(0, 78e3);
    pages.push({
      pageNumber,
      heading: detectHeading(sliced, `Section ${pageNumber}`),
      text: sliced,
      charCount: sliced.length
    });
  }
  return pages;
}
async function extractPdfViaGeminiOcr(buffer) {
  const ai = getGeminiClient();
  const base64 = buffer.toString("base64");
  const interaction = await ai.interactions.create({
    model: CHAT_MODEL,
    store: false,
    system_instruction: "Transcribe the attached PDF faithfully page by page. Output ONLY valid JSON matching the requested schema.",
    input: [
      {
        type: "text",
        text: "Extract all readable text, headings, and tables from every page of this PDF preserving exact page numbers."
      },
      {
        type: "document",
        mime_type: "application/pdf",
        data: base64
      }
    ],
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          pages: {
            type: "array",
            items: {
              type: "object",
              properties: {
                pageNumber: { type: "integer" },
                heading: { type: "string" },
                text: { type: "string" }
              },
              required: ["pageNumber", "text"]
            }
          }
        },
        required: ["pages"]
      }
    }
  });
  const rawJson = extractInteractionText(interaction);
  const parsed = JSON.parse(rawJson);
  const pages = (parsed.pages ?? []).map((p, idx) => {
    const text = cleanText(p.text || "").slice(0, 78e3);
    return {
      pageNumber: p.pageNumber > 0 ? Math.floor(p.pageNumber) : idx + 1,
      heading: (p.heading || detectHeading(text, `Page ${idx + 1}`)).slice(0, 280),
      text,
      charCount: text.length
    };
  }).filter((p) => p.text.length > 0);
  return pages;
}
async function extractDocumentPages(buffer, fileType) {
  if (fileType === "pdf") {
    let rawPages = [];
    try {
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const extracted = await extractText(pdf, { mergePages: false });
      rawPages = Array.isArray(extracted.text) ? extracted.text : [String(extracted.text || "")];
    } catch {
      rawPages = [];
    }
    const parsedPages = rawPages.map((pageText, idx) => {
      const cleaned = cleanText(pageText).slice(0, 78e3);
      return {
        pageNumber: idx + 1,
        heading: detectHeading(cleaned, `Page ${idx + 1}`).slice(0, 280),
        text: cleaned,
        charCount: cleaned.length
      };
    }).filter((p) => p.text.length > 0);
    const totalChars = parsedPages.reduce((sum, p) => sum + p.charCount, 0);
    if (totalChars >= 40) {
      return { pages: parsedPages, usedOcr: false };
    }
    const ocrPages = await extractPdfViaGeminiOcr(buffer);
    if (ocrPages.length === 0) {
      throw new Error("Could not extract readable text from this PDF document.");
    }
    return { pages: ocrPages, usedOcr: true };
  }
  if (fileType === "docx") {
    const result = await mammoth.extractRawText({ buffer });
    const pages2 = splitLongTextIntoPages(result.value || "");
    if (pages2.length === 0) {
      throw new Error("No readable text found inside this DOCX document.");
    }
    return { pages: pages2, usedOcr: false };
  }
  const text = buffer.toString("utf8");
  const pages = splitLongTextIntoPages(text);
  if (pages.length === 0) {
    throw new Error("The uploaded text file is empty.");
  }
  return { pages, usedOcr: false };
}
function chunkPages(pages, chunkSize = 900, chunkOverlap = 150, maxChunks = 250) {
  const safeChunkSize = Math.max(300, Math.min(2400, Math.floor(chunkSize)));
  const safeOverlap = Math.max(0, Math.min(Math.floor(safeChunkSize * 0.4), Math.floor(chunkOverlap)));
  const step = Math.max(150, safeChunkSize - safeOverlap);
  const chunks = [];
  let chunkIndex = 0;
  for (const page of pages) {
    const text = page.text.trim();
    if (!text) continue;
    if (text.length <= safeChunkSize) {
      chunks.push({
        chunkIndex,
        pageNumber: page.pageNumber,
        heading: page.heading.slice(0, 280),
        text: text.slice(0, 4200),
        tokenEstimate: Math.max(1, Math.ceil(text.length / 4))
      });
      chunkIndex += 1;
      if (chunks.length >= maxChunks) break;
      continue;
    }
    let cursor = 0;
    while (cursor < text.length && chunks.length < maxChunks) {
      let end = Math.min(text.length, cursor + safeChunkSize);
      if (end < text.length) {
        const lastPeriod = text.lastIndexOf(". ", end);
        const lastBreak = text.lastIndexOf("\n", end);
        const boundary = Math.max(lastPeriod + 1, lastBreak);
        if (boundary > cursor + safeChunkSize * 0.55) {
          end = boundary;
        }
      }
      const slice = text.slice(cursor, end).trim();
      if (slice.length >= 20) {
        chunks.push({
          chunkIndex,
          pageNumber: page.pageNumber,
          heading: page.heading.slice(0, 280),
          text: slice.slice(0, 4200),
          tokenEstimate: Math.max(1, Math.ceil(slice.length / 4))
        });
        chunkIndex += 1;
      }
      if (end >= text.length) break;
      cursor = Math.max(cursor + step, end - safeOverlap);
    }
    if (chunks.length >= maxChunks) break;
  }
  return chunks;
}

// server/retrieval.ts
var STOPWORDS = /* @__PURE__ */ new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "but",
  "in",
  "on",
  "at",
  "to",
  "for",
  "of",
  "with",
  "by",
  "from",
  "as",
  "is",
  "was",
  "are",
  "were",
  "be",
  "been",
  "being",
  "have",
  "has",
  "had",
  "do",
  "does",
  "did",
  "will",
  "would",
  "should",
  "could",
  "can",
  "may",
  "might",
  "this",
  "that",
  "these",
  "those",
  "it",
  "its",
  "they",
  "them",
  "their",
  "what",
  "which",
  "who",
  "whom",
  "when",
  "where",
  "why",
  "how",
  "about",
  "into",
  "over",
  "after",
  "before"
]);
function tokenize(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}
function cosineSimilarity(a, b) {
  if (!a.length || !b.length) return 0;
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (!Number.isFinite(denom) || denom === 0) return 0;
  return dot / denom;
}
function hybridRetrieve(query, queryEmbedding, chunks, topK = 8) {
  if (chunks.length === 0) return [];
  const queryTokens = tokenize(query);
  const queryLower = query.toLowerCase().trim();
  const docTokensList = chunks.map((c) => tokenize(`${c.heading || ""} ${c.documentName} ${c.text}`));
  const avgDocLen = docTokensList.reduce((sum, tokens) => sum + tokens.length, 0) / Math.max(1, docTokensList.length);
  const df = /* @__PURE__ */ new Map();
  for (const tokens of docTokensList) {
    const unique = new Set(tokens);
    for (const token of unique) {
      df.set(token, (df.get(token) ?? 0) + 1);
    }
  }
  const k1 = 1.5;
  const b = 0.75;
  const N = chunks.length;
  const scored = chunks.map((chunk, idx) => {
    const semanticScore = Math.max(0, cosineSimilarity(queryEmbedding, chunk.embedding || []));
    const tokens = docTokensList[idx];
    const tf = /* @__PURE__ */ new Map();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    let lexicalScore = 0;
    for (const qt of queryTokens) {
      const freq = tf.get(qt) ?? 0;
      if (freq === 0) continue;
      const docFreq = df.get(qt) ?? 0;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
      const normTf = freq * (k1 + 1) / (freq + k1 * (1 - b + b * (tokens.length / Math.max(1, avgDocLen))));
      lexicalScore += idf * normTf;
    }
    if (queryLower.length >= 6 && chunk.text.toLowerCase().includes(queryLower)) {
      lexicalScore += 1.5;
    }
    return { chunk, semanticScore, lexicalScore };
  });
  const semanticOrder = [...scored].sort((a, b2) => b2.semanticScore - a.semanticScore);
  const lexicalOrder = [...scored].sort((a, b2) => b2.lexicalScore - a.lexicalScore);
  const rrfScores = /* @__PURE__ */ new Map();
  const rrfK = 60;
  semanticOrder.forEach((item, rank) => {
    rrfScores.set(item.chunk.id, (rrfScores.get(item.chunk.id) ?? 0) + 1 / (rrfK + rank + 1));
  });
  lexicalOrder.forEach((item, rank) => {
    if (item.lexicalScore > 0) {
      rrfScores.set(item.chunk.id, (rrfScores.get(item.chunk.id) ?? 0) + 0.85 / (rrfK + rank + 1));
    }
  });
  return scored.map((item) => ({
    ...item,
    fusedScore: Number((rrfScores.get(item.chunk.id) ?? 0).toFixed(5))
  })).sort((a, b2) => b2.fusedScore - a.fusedScore || b2.semanticScore - a.semanticScore).slice(0, Math.max(1, Math.min(20, topK)));
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var firebaseConfigPath = path.resolve(__dirname, "firebase-applet-config.json");
var firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, "utf8"));
var adminApp = getApps().length ? getApp() : initializeApp({ projectId: firebaseConfig.projectId });
var adminAuth = getAuth(adminApp);
async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Missing authentication token." });
    return;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ error: "Empty authentication token." });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: "Verified email address is required." });
      return;
    }
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired authentication token." });
  }
}
var app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "25mb" }));
var upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024,
    // 50MB
    files: 1
  }
});
function detectFileType(fileName, mimeType) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf") || mimeType === "application/pdf") return "pdf";
  if (lower.endsWith(".docx") || mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    return "docx";
  }
  if (lower.endsWith(".txt") || lower.endsWith(".md") || mimeType === "text/plain" || mimeType === "text/markdown") {
    return "txt";
  }
  return null;
}
function sendSseEvent(res, event, data) {
  res.write(`event: ${event}
`);
  res.write(`data: ${JSON.stringify(data)}

`);
}
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, status: "live" });
});
app.post("/api/documents/process", requireAuth, upload.single("file"), async (req, res) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: "No document file uploaded." });
    return;
  }
  const fileType = detectFileType(file.originalname, file.mimetype);
  if (!fileType) {
    res.status(400).json({ error: "Unsupported file type. Upload a PDF, DOCX, TXT, or MD file." });
    return;
  }
  const chunkSize = Number(req.body?.chunkSize) || 900;
  const chunkOverlap = Number(req.body?.chunkOverlap) || 150;
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();
  const startedAt = Date.now();
  const stages = [
    { key: "upload", label: "File Upload", status: "completed", durationMs: 0, detail: `${Math.round(file.size / 1024)} KB received` }
  ];
  sendSseEvent(res, "progress", {
    stage: "upload",
    queueStatus: "running",
    progressPct: 12,
    message: `Uploaded ${file.originalname} (${Math.round(file.size / 1024)} KB)`,
    stages
  });
  try {
    const extractStart = Date.now();
    sendSseEvent(res, "progress", {
      stage: "extracting",
      queueStatus: "running",
      progressPct: 24,
      message: `Extracting text from ${fileType.toUpperCase()} pages...`,
      stages: [...stages, { key: "extract", label: "Text Extraction", status: "running", durationMs: 0, detail: "Parsing pages" }]
    });
    const { pages, usedOcr } = await extractDocumentPages(file.buffer, fileType);
    const extractMs = Date.now() - extractStart;
    stages.push({
      key: "extract",
      label: "Text Extraction",
      status: "completed",
      durationMs: extractMs,
      detail: `${pages.length} page${pages.length === 1 ? "" : "s"} extracted${usedOcr ? " (OCR)" : ""}`
    });
    const cleanStart = Date.now();
    const totalChars = pages.reduce((acc, p) => acc + p.charCount, 0);
    const cleanMs = Date.now() - cleanStart;
    stages.push({
      key: "clean",
      label: "Content Cleaning",
      status: "completed",
      durationMs: cleanMs,
      detail: `${totalChars.toLocaleString()} normalized characters`
    });
    sendSseEvent(res, "progress", {
      stage: "cleaning",
      queueStatus: "running",
      progressPct: 45,
      message: `Normalized ${totalChars.toLocaleString()} characters across ${pages.length} pages`,
      stages
    });
    const chunkStart = Date.now();
    const chunks = chunkPages(pages, chunkSize, chunkOverlap);
    if (chunks.length === 0) {
      throw new Error("Document produced zero searchable text chunks.");
    }
    const chunkMs = Date.now() - chunkStart;
    stages.push({
      key: "chunk",
      label: "Text Chunking",
      status: "completed",
      durationMs: chunkMs,
      detail: `${chunks.length} chunks (${chunkSize} chars, ${chunkOverlap} overlap)`
    });
    sendSseEvent(res, "progress", {
      stage: "chunking",
      queueStatus: "running",
      progressPct: 60,
      message: `Generated ${chunks.length} overlapping retrieval chunks`,
      stages
    });
    const embedStart = Date.now();
    sendSseEvent(res, "progress", {
      stage: "embedding",
      queueStatus: "running",
      progressPct: 72,
      message: `Generating ${chunks.length} vector embeddings...`,
      stages: [...stages, { key: "embed", label: "Embedding Generation", status: "running", durationMs: 0, detail: EMBEDDING_MODEL }]
    });
    const vectors = await embedTexts(chunks.map((c) => `${c.heading}
${c.text}`));
    const embedMs = Date.now() - embedStart;
    stages.push({
      key: "embed",
      label: "Embedding Generation",
      status: "completed",
      durationMs: embedMs,
      detail: `${vectors.length} vectors (${vectors[0]?.length ?? 0} dims)`
    });
    const indexedChunks = chunks.map((chunk, idx) => ({
      ...chunk,
      embedding: vectors[idx] ?? []
    }));
    stages.push({
      key: "index",
      label: "Vector Indexing",
      status: "completed",
      durationMs: 0,
      detail: "Ready for Firestore persistence"
    });
    const processingMs = Date.now() - startedAt;
    const extractedPreview = pages.slice(0, 3).map((p) => p.text).join("\n\n").slice(0, 3800);
    sendSseEvent(res, "complete", {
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
      chunks: indexedChunks
    });
    res.end();
  } catch (error) {
    const parsed = parseGeminiError(error);
    sendSseEvent(res, "error", {
      status: parsed.status,
      error: parsed.message,
      stages
    });
    res.end();
  }
});
var embedSchema = z.object({
  text: z.string().min(1).max(8e3)
});
app.post("/api/embed", requireAuth, async (req, res) => {
  const parsed = embedSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Provide a valid text string to embed." });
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
var chatChunkSchema = z.object({
  id: z.string().min(1).max(128),
  documentId: z.string().min(1).max(128),
  documentName: z.string().min(1).max(240),
  pageNumber: z.number().int().min(1).max(1e4),
  chunkIndex: z.number().int().min(0).max(5e4),
  heading: z.string().max(300).optional(),
  text: z.string().min(1).max(4500),
  embedding: z.array(z.number()).max(256)
});
var chatSchema = z.object({
  query: z.string().min(1).max(4e3),
  history: z.array(
    z.object({
      role: z.enum(["user", "assistant"]),
      content: z.string().max(8e3)
    })
  ).max(12).optional(),
  chunks: z.array(chatChunkSchema).max(600),
  topK: z.number().int().min(1).max(12).optional(),
  threshold: z.number().min(0).max(1).optional()
});
app.post("/api/chat", requireAuth, async (req, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid chat request payload." });
    return;
  }
  const startedAt = Date.now();
  const { query, history = [], chunks, topK = 8, threshold = 0.25 } = parsed.data;
  try {
    if (chunks.length === 0) {
      res.json({
        answer: "There are no indexed documents in the selected scope yet. Upload a PDF, DOCX, or TXT document first so I can answer with verified page-level citations.",
        citations: [],
        insufficientEvidence: true,
        tokensUsed: 0,
        latencyMs: Date.now() - startedAt,
        retrievedCount: 0
      });
      return;
    }
    const queryEmbedding = await embedQuery(query);
    const ranked = hybridRetrieve(query, queryEmbedding, chunks, topK);
    const strongMatches = ranked.filter((r) => r.semanticScore >= threshold || r.lexicalScore >= 0.4);
    const selected = strongMatches.length > 0 ? strongMatches : ranked.slice(0, Math.min(3, ranked.length));
    const sourceMap = /* @__PURE__ */ new Map();
    const contextBlocks = selected.map((item, idx) => {
      const sourceId = `S${idx + 1}`;
      sourceMap.set(sourceId, item.chunk);
      return `[${sourceId}] Document: "${item.chunk.documentName}" | Page: ${item.chunk.pageNumber} | Section: ${item.chunk.heading || "General"}
${item.chunk.text}`;
    }).join("\n\n---\n\n");
    const historyText = history.slice(-6).map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content.slice(0, 1200)}`).join("\n");
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: CHAT_MODEL,
      store: false,
      system_instruction: `You are DocuMind AI, an enterprise document intelligence assistant.
Answer the user's question strictly using ONLY the provided document excerpts ([S1], [S2], ...).
Rules:
1. Never invent facts, numbers, dates, or quotes not directly supported by the excerpts.
2. When referencing information from a source, cite it inline with [S1], [S2], etc., and list those exact source IDs in cited_source_ids.
3. If the provided excerpts do not contain enough evidence to answer accurately, set insufficient_evidence to true and clearly explain what information is missing.
4. Format answers clearly with concise Markdown (short paragraphs, bullet points, or tables when helpful).
5. Output ONLY valid JSON matching the requested schema.`,
      input: [
        {
          type: "text",
          text: `${historyText ? `Recent conversation:
${historyText}

` : ""}Retrieved Document Excerpts:
${contextBlocks}

User Question: ${query}`
        }
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            answer: { type: "string" },
            cited_source_ids: {
              type: "array",
              items: { type: "string" }
            },
            insufficient_evidence: { type: "boolean" }
          },
          required: ["answer", "cited_source_ids", "insufficient_evidence"]
        }
      }
    });
    const rawText = extractInteractionText(interaction);
    const tokensUsed = extractTokenUsage(interaction);
    const modelOutput = JSON.parse(rawText);
    const uniqueIds = Array.from(new Set(modelOutput.cited_source_ids || []));
    const citations = uniqueIds.map((sid) => {
      const cleanId = sid.replace(/[\[\]]/g, "").trim();
      const chunk = sourceMap.get(cleanId);
      if (!chunk) return null;
      const rankedMatch = selected.find((s) => s.chunk.id === chunk.id);
      return {
        document_id: chunk.documentId,
        document_name: chunk.documentName,
        page_number: chunk.pageNumber,
        chunk_id: chunk.id,
        quoted_text: chunk.text.slice(0, 420),
        confidence_score: Number(Math.min(0.99, Math.max(0.1, rankedMatch?.semanticScore ?? 0.5)).toFixed(2))
      };
    }).filter((c) => c !== null).slice(0, 12);
    res.json({
      answer: modelOutput.answer,
      citations,
      insufficientEvidence: Boolean(modelOutput.insufficient_evidence) || citations.length === 0,
      tokensUsed,
      latencyMs: Date.now() - startedAt,
      retrievedCount: selected.length
    });
  } catch (error) {
    const err = parseGeminiError(error);
    res.status(err.status).json({ error: err.message });
  }
});
var summarizeSchema = z.object({
  documentId: z.string().min(1).max(128),
  documentName: z.string().min(1).max(240),
  mode: z.string().min(1).max(60),
  pages: z.array(
    z.object({
      pageNumber: z.number().int().min(1).max(1e4),
      heading: z.string().max(300).optional(),
      text: z.string().max(25e3)
    })
  ).min(1).max(60)
});
app.post("/api/summarize", requireAuth, async (req, res) => {
  const parsed = summarizeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid summarization payload." });
    return;
  }
  const startedAt = Date.now();
  const { documentId, documentName, mode, pages } = parsed.data;
  const sourceText = pages.map((p) => `[Page ${p.pageNumber}${p.heading ? ` - ${p.heading}` : ""}]
${p.text}`).join("\n\n").slice(0, 9e4);
  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: CHAT_MODEL,
      store: false,
      system_instruction: `You are DocuMind AI, an enterprise document analyst. Generate an accurate, grounded "${mode}" summary strictly from the provided document pages. Do not invent facts. Output valid JSON matching the requested schema.`,
      input: [
        {
          type: "text",
          text: `Document: "${documentName}"
Requested summary mode: ${mode}

${sourceText}`
        }
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            content: { type: "string" },
            keyPoints: {
              type: "array",
              items: { type: "string" }
            },
            referencedPages: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  pageNumber: { type: "integer" },
                  quote: { type: "string" }
                },
                required: ["pageNumber", "quote"]
              }
            }
          },
          required: ["title", "content", "keyPoints", "referencedPages"]
        }
      }
    });
    const rawText = extractInteractionText(interaction);
    const tokensUsed = extractTokenUsage(interaction);
    const result = JSON.parse(rawText);
    const validPageNums = new Set(pages.map((p) => p.pageNumber));
    const citations = (result.referencedPages || []).filter((ref) => validPageNums.has(ref.pageNumber)).slice(0, 12).map((ref, idx) => ({
      document_id: documentId,
      document_name: documentName,
      page_number: ref.pageNumber,
      chunk_id: `page_${ref.pageNumber}_${idx}`,
      quoted_text: ref.quote.slice(0, 320),
      confidence_score: 0.92
    }));
    res.json({
      title: result.title.slice(0, 200),
      content: result.content.slice(0, 48e3),
      keyPoints: (result.keyPoints || []).slice(0, 16),
      citations,
      tokensUsed,
      latencyMs: Date.now() - startedAt
    });
  } catch (error) {
    const err = parseGeminiError(error);
    res.status(err.status).json({ error: err.message });
  }
});
var compareSchema = z.object({
  documents: z.array(
    z.object({
      id: z.string().min(1).max(128),
      name: z.string().min(1).max(240),
      text: z.string().min(1).max(4e4)
    })
  ).min(2).max(5),
  focusArea: z.string().max(400).optional()
});
app.post("/api/compare", requireAuth, async (req, res) => {
  const parsed = compareSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Select between 2 and 5 indexed documents to compare." });
    return;
  }
  const startedAt = Date.now();
  const { documents, focusArea } = parsed.data;
  const combined = documents.map((doc, idx) => `=== DOCUMENT ${idx + 1}: "${doc.name}" (id: ${doc.id}) ===
${doc.text.slice(0, 28e3)}`).join("\n\n");
  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: CHAT_MODEL,
      store: false,
      system_instruction: `You are DocuMind AI, an enterprise document comparison engine. Compare the provided documents strictly based on their actual contents. Highlight material differences, alignment, and conflicts. Output ONLY valid JSON matching the requested schema.`,
      input: [
        {
          type: "text",
          text: `${focusArea ? `Comparison focus: ${focusArea}

` : ""}${combined}`
        }
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            overview: { type: "string" },
            similarities: {
              type: "array",
              items: { type: "string" }
            },
            differences: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  topic: { type: "string" },
                  severity: { type: "string" },
                  summary: { type: "string" },
                  positions: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        documentName: { type: "string" },
                        stance: { type: "string" }
                      },
                      required: ["documentName", "stance"]
                    }
                  }
                },
                required: ["topic", "severity", "summary", "positions"]
              }
            }
          },
          required: ["title", "overview", "similarities", "differences"]
        }
      }
    });
    const rawText = extractInteractionText(interaction);
    const tokensUsed = extractTokenUsage(interaction);
    const result = JSON.parse(rawText);
    res.json({
      title: result.title.slice(0, 200),
      overview: result.overview.slice(0, 19e3),
      similarities: (result.similarities || []).slice(0, 16),
      differences: (result.differences || []).slice(0, 24),
      tokensUsed,
      latencyMs: Date.now() - startedAt
    });
  } catch (error) {
    const err = parseGeminiError(error);
    res.status(err.status).json({ error: err.message });
  }
});
app.use((err, _req, res, _next) => {
  if (err?.code === "LIMIT_FILE_SIZE") {
    res.status(413).json({ error: "File exceeds the 50 MB upload limit." });
    return;
  }
  res.status(500).json({ error: err?.message || "Unexpected server error." });
});
async function startServer() {
  const port = Number(process.env.PORT) || 3e3;
  const isProduction = process.env.NODE_ENV === "production";
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }
  app.listen(port, "0.0.0.0", () => {
    console.log(`DocuMind AI server listening on http://localhost:${port}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start DocuMind AI server:", err);
  process.exit(1);
});
