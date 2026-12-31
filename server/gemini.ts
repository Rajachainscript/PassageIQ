import { GoogleGenAI } from '@google/genai';

export const CHAT_MODEL = 'gemini-helium';
export const EMBEDDING_MODEL = 'gemini-embedding-2';
export const EMBEDDING_DIMENSIONS = 256;

let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error('Server AI credentials are not configured. Set GEMINI_API_KEY in environment secrets.');
    (err as Error & { status?: number }).status = 500;
    throw err;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export function normalizeVector(values: number[]): number[] {
  const clipped = values.slice(0, EMBEDDING_DIMENSIONS);
  let norm = 0;
  for (const v of clipped) norm += v * v;
  norm = Math.sqrt(norm);
  if (!Number.isFinite(norm) || norm === 0) return clipped.map(() => 0);
  return clipped.map((v) => Number((v / norm).toFixed(6)));
}

async function embedSingleText(text: string, attempt = 0): Promise<number[]> {
  const ai = getGeminiClient();
  try {
    const response = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: text.slice(0, 8000),
      config: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
      },
    });

    const typed = response as {
      embeddings?: Array<{ values?: number[] }>;
      embedding?: { values?: number[] };
    };
    const values = typed.embeddings?.[0]?.values ?? typed.embedding?.values;
    if (!Array.isArray(values) || values.length === 0) {
      throw new Error('Embedding service returned an empty vector.');
    }
    return normalizeVector(values);
  } catch (error) {
    const status = Number((error as { status?: number; code?: number })?.status || (error as { code?: number })?.code || 0);
    if ((status === 429 || status === 503) && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
      return embedSingleText(text, attempt + 1);
    }
    throw error;
  }
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const concurrency = 5;
  const results: number[][] = new Array(texts.length);

  for (let i = 0; i < texts.length; i += concurrency) {
    const slice = texts.slice(i, i + concurrency);
    const vectors = await Promise.all(slice.map((t) => embedSingleText(t)));
    for (let j = 0; j < vectors.length; j += 1) {
      results[i + j] = vectors[j];
    }
  }

  return results;
}

export async function embedQuery(text: string): Promise<number[]> {
  const [vec] = await embedTexts([text]);
  if (!vec || vec.length === 0) {
    throw new Error('Failed to generate query embedding.');
  }
  return vec;
}

export function extractInteractionText(interaction: unknown): string {
  const obj = interaction as { output_text?: string; outputs?: Array<{ text?: string; content?: Array<{ text?: string }> }> };
  if (typeof obj?.output_text === 'string' && obj.output_text.trim().length > 0) {
    return obj.output_text;
  }
  if (Array.isArray(obj?.outputs)) {
    for (const out of obj.outputs) {
      if (typeof out?.text === 'string' && out.text.trim().length > 0) return out.text;
      if (Array.isArray(out?.content)) {
        const joined = out.content.map((c) => c?.text ?? '').join('').trim();
        if (joined) return joined;
      }
    }
  }
  return '';
}

export function extractTokenUsage(interaction: unknown): number {
  const usage = (interaction as { usage?: { total_tokens?: number; input_tokens?: number; output_tokens?: number } })?.usage;
  if (!usage) return 0;
  if (typeof usage.total_tokens === 'number' && usage.total_tokens >= 0) return Math.round(usage.total_tokens);
  const input = typeof usage.input_tokens === 'number' ? usage.input_tokens : 0;
  const output = typeof usage.output_tokens === 'number' ? usage.output_tokens : 0;
  return Math.round(input + output);
}

export function parseGeminiError(error: unknown): { status: number; message: string } {
  const err = error as { status?: number; code?: number; message?: string };
  const rawMessage = err?.message || 'Unexpected AI service error.';
  const status = Number(err?.status || err?.code || 0);

  if (status === 400 || rawMessage.toLowerCase().includes('api key')) {
    return { status: 400, message: rawMessage };
  }
  if (status === 401) {
    return { status: 401, message: 'AI service authentication failed.' };
  }
  if (status === 403) {
    return { status: 403, message: 'Access to the AI model was denied.' };
  }
  if (status === 429) {
    return { status: 429, message: 'AI rate limit reached. Please retry in a moment.' };
  }
  return { status: status >= 400 && status < 600 ? status : 500, message: rawMessage };
}
