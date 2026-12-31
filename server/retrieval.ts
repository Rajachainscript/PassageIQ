export interface RetrievableChunk {
  id: string;
  documentId: string;
  documentName: string;
  pageNumber: number;
  chunkIndex: number;
  heading?: string;
  text: string;
  embedding: number[];
}

export interface RankedChunk {
  chunk: RetrievableChunk;
  semanticScore: number;
  lexicalScore: number;
  fusedScore: number;
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'from', 'as', 'is', 'was', 'are', 'were', 'be', 'been', 'being', 'have', 'has',
  'had', 'do', 'does', 'did', 'will', 'would', 'should', 'could', 'can', 'may', 'might',
  'this', 'that', 'these', 'those', 'it', 'its', 'they', 'them', 'their', 'what', 'which',
  'who', 'whom', 'when', 'where', 'why', 'how', 'about', 'into', 'over', 'after', 'before',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

function cosineSimilarity(a: number[], b: number[]): number {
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

export function hybridRetrieve(
  query: string,
  queryEmbedding: number[],
  chunks: RetrievableChunk[],
  topK = 8
): RankedChunk[] {
  if (chunks.length === 0) return [];

  const queryTokens = tokenize(query);
  const queryLower = query.toLowerCase().trim();
  const docTokensList = chunks.map((c) => tokenize(`${c.heading || ''} ${c.documentName} ${c.text}`));
  const avgDocLen =
    docTokensList.reduce((sum, tokens) => sum + tokens.length, 0) / Math.max(1, docTokensList.length);

  // Document frequency for BM25
  const df = new Map<string, number>();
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
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);

    let lexicalScore = 0;
    for (const qt of queryTokens) {
      const freq = tf.get(qt) ?? 0;
      if (freq === 0) continue;
      const docFreq = df.get(qt) ?? 0;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
      const normTf = (freq * (k1 + 1)) / (freq + k1 * (1 - b + b * (tokens.length / Math.max(1, avgDocLen))));
      lexicalScore += idf * normTf;
    }

    // Small phrase match boost for exact query substring or heading overlap
    if (queryLower.length >= 6 && chunk.text.toLowerCase().includes(queryLower)) {
      lexicalScore += 1.5;
    }

    return { chunk, semanticScore, lexicalScore };
  });

  const semanticOrder = [...scored].sort((a, b) => b.semanticScore - a.semanticScore);
  const lexicalOrder = [...scored].sort((a, b) => b.lexicalScore - a.lexicalScore);

  const rrfScores = new Map<string, number>();
  const rrfK = 60;

  semanticOrder.forEach((item, rank) => {
    rrfScores.set(item.chunk.id, (rrfScores.get(item.chunk.id) ?? 0) + 1 / (rrfK + rank + 1));
  });

  lexicalOrder.forEach((item, rank) => {
    if (item.lexicalScore > 0) {
      rrfScores.set(item.chunk.id, (rrfScores.get(item.chunk.id) ?? 0) + 0.85 / (rrfK + rank + 1));
    }
  });

  return scored
    .map((item) => ({
      ...item,
      fusedScore: Number((rrfScores.get(item.chunk.id) ?? 0).toFixed(5)),
    }))
    .sort((a, b) => b.fusedScore - a.fusedScore || b.semanticScore - a.semanticScore)
    .slice(0, Math.max(1, Math.min(20, topK)));
}
