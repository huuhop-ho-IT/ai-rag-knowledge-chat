/**
 * Splits raw text into overlapping fixed-size chunks for embedding.
 * Overlap prevents losing context at chunk boundaries when a sentence with
 * relevant information straddles two chunks.
 */
export function chunkText(text: string, chunkSize: number, overlap: number): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  if (overlap >= chunkSize) {
    throw new Error('chunkOverlap must be smaller than chunkSize');
  }

  const chunks: string[] = [];
  let start = 0;

  while (start < normalized.length) {
    const end = Math.min(start + chunkSize, normalized.length);
    const slice = normalized.slice(start, end).trim();
    if (slice.length > 0) chunks.push(slice);
    if (end === normalized.length) break;
    start = end - overlap;
  }

  return chunks;
}
