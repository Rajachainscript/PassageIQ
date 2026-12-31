import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';
import { CHAT_MODEL, extractInteractionText, getGeminiClient } from './gemini.ts';

export interface ExtractedPage {
  pageNumber: number;
  heading: string;
  text: string;
  charCount: number;
}

export interface ExtractedChunk {
  chunkIndex: number;
  pageNumber: number;
  heading: string;
  text: string;
  tokenEstimate: number;
}

export function cleanText(raw: string): string {
  return raw
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function detectHeading(text: string, fallback: string): string {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  for (const line of lines.slice(0, 4)) {
    if (line.length >= 3 && line.length <= 120 && !line.endsWith('.') && !line.endsWith(',')) {
      return line.replace(/^#+\s*/, '');
    }
  }
  return fallback;
}

function splitLongTextIntoPages(text: string, targetChars = 2600): ExtractedPage[] {
  const cleaned = cleanText(text);
  if (!cleaned) return [];

  const paragraphs = cleaned.split(/\n\n+/);
  const pages: ExtractedPage[] = [];
  let buffer = '';
  let pageNumber = 1;

  for (const para of paragraphs) {
    const candidate = buffer ? `${buffer}\n\n${para}` : para;
    if (candidate.length > targetChars && buffer.length > 0) {
      const sliced = buffer.slice(0, 78000);
      pages.push({
        pageNumber,
        heading: detectHeading(sliced, `Section ${pageNumber}`),
        text: sliced,
        charCount: sliced.length,
      });
      pageNumber += 1;
      buffer = para;
    } else {
      buffer = candidate;
    }
  }

  if (buffer.trim()) {
    const sliced = buffer.trim().slice(0, 78000);
    pages.push({
      pageNumber,
      heading: detectHeading(sliced, `Section ${pageNumber}`),
      text: sliced,
      charCount: sliced.length,
    });
  }

  return pages;
}

async function extractPdfViaGeminiOcr(buffer: Buffer): Promise<ExtractedPage[]> {
  const ai = getGeminiClient();
  const base64 = buffer.toString('base64');
  const interaction = await ai.interactions.create({
    model: CHAT_MODEL,
    store: false,
    system_instruction: 'Transcribe the attached PDF faithfully page by page. Output ONLY valid JSON matching the requested schema.',
    input: [
      {
        type: 'text',
        text: 'Extract all readable text, headings, and tables from every page of this PDF preserving exact page numbers.',
      },
      {
        type: 'document',
        mime_type: 'application/pdf',
        data: base64,
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          pages: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                pageNumber: { type: 'integer' },
                heading: { type: 'string' },
                text: { type: 'string' },
              },
              required: ['pageNumber', 'text'],
            },
          },
        },
        required: ['pages'],
      },
    },
  });

  const rawJson = extractInteractionText(interaction);
  const parsed = JSON.parse(rawJson) as { pages?: Array<{ pageNumber: number; heading?: string; text: string }> };
  const pages = (parsed.pages ?? [])
    .map((p, idx) => {
      const text = cleanText(p.text || '').slice(0, 78000);
      return {
        pageNumber: p.pageNumber > 0 ? Math.floor(p.pageNumber) : idx + 1,
        heading: (p.heading || detectHeading(text, `Page ${idx + 1}`)).slice(0, 280),
        text,
        charCount: text.length,
      };
    })
    .filter((p) => p.text.length > 0);

  return pages;
}

export async function extractDocumentPages(
  buffer: Buffer,
  fileType: 'pdf' | 'docx' | 'txt'
): Promise<{ pages: ExtractedPage[]; usedOcr: boolean }> {
  if (fileType === 'pdf') {
    let rawPages: string[] = [];
    try {
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const extracted = await extractText(pdf, { mergePages: false });
      rawPages = Array.isArray(extracted.text) ? extracted.text : [String(extracted.text || '')];
    } catch {
      rawPages = [];
    }

    const parsedPages: ExtractedPage[] = rawPages
      .map((pageText, idx) => {
        const cleaned = cleanText(pageText).slice(0, 78000);
        return {
          pageNumber: idx + 1,
          heading: detectHeading(cleaned, `Page ${idx + 1}`).slice(0, 280),
          text: cleaned,
          charCount: cleaned.length,
        };
      })
      .filter((p) => p.text.length > 0);

    const totalChars = parsedPages.reduce((sum, p) => sum + p.charCount, 0);
    if (totalChars >= 40) {
      return { pages: parsedPages, usedOcr: false };
    }

    // Scanned or image-only PDF: use live Gemini multimodal OCR
    const ocrPages = await extractPdfViaGeminiOcr(buffer);
    if (ocrPages.length === 0) {
      throw new Error('Could not extract readable text from this PDF document.');
    }
    return { pages: ocrPages, usedOcr: true };
  }

  if (fileType === 'docx') {
    const result = await mammoth.extractRawText({ buffer });
    const pages = splitLongTextIntoPages(result.value || '');
    if (pages.length === 0) {
      throw new Error('No readable text found inside this DOCX document.');
    }
    return { pages, usedOcr: false };
  }

  const text = buffer.toString('utf8');
  const pages = splitLongTextIntoPages(text);
  if (pages.length === 0) {
    throw new Error('The uploaded text file is empty.');
  }
  return { pages, usedOcr: false };
}

export function chunkPages(
  pages: ExtractedPage[],
  chunkSize = 900,
  chunkOverlap = 150,
  maxChunks = 250
): ExtractedChunk[] {
  const safeChunkSize = Math.max(300, Math.min(2400, Math.floor(chunkSize)));
  const safeOverlap = Math.max(0, Math.min(Math.floor(safeChunkSize * 0.4), Math.floor(chunkOverlap)));
  const step = Math.max(150, safeChunkSize - safeOverlap);

  const chunks: ExtractedChunk[] = [];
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
        tokenEstimate: Math.max(1, Math.ceil(text.length / 4)),
      });
      chunkIndex += 1;
      if (chunks.length >= maxChunks) break;
      continue;
    }

    let cursor = 0;
    while (cursor < text.length && chunks.length < maxChunks) {
      let end = Math.min(text.length, cursor + safeChunkSize);
      if (end < text.length) {
        const lastPeriod = text.lastIndexOf('. ', end);
        const lastBreak = text.lastIndexOf('\n', end);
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
          tokenEstimate: Math.max(1, Math.ceil(slice.length / 4)),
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
