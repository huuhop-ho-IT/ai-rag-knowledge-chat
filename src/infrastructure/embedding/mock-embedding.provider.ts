import { createHash } from 'crypto';
import { Injectable } from '@nestjs/common';
import { IEmbeddingProvider } from '../../application/ports/embedding-provider.port';

/**
 * Deterministic mock embedding with a lightweight bag-of-words signal so that
 * texts sharing words land closer in vector space. Good enough for demos / tests
 * without calling OpenAI — not a substitute for a real embedding model.
 */
@Injectable()
export class MockEmbeddingProvider implements IEmbeddingProvider {
  readonly dimensions = 1536;

  async embed(text: string): Promise<number[]> {
    return this.buildVector(text);
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    return texts.map((t) => this.buildVector(t));
  }

  private buildVector(text: string): number[] {
    const vector = new Array<number>(this.dimensions).fill(0);
    const words = tokenize(text);

    // Tiny baseline so empty / unrelated texts still differ slightly.
    const seed = createHash('sha256').update(text.trim().toLowerCase()).digest();
    for (let i = 0; i < this.dimensions; i++) {
      vector[i] = (((seed[i % seed.length] + i * 17) % 256) / 255 - 0.5) * 0.04;
    }

    // Shared vocabulary → overlapping dimensions → lower cosine distance.
    for (const word of words) {
      const h = createHash('sha256').update(word).digest();
      for (let k = 0; k < 12; k++) {
        const idx = (h[k % 16] + h[(k + 8) % 16] * 256) % this.dimensions;
        vector[idx] += 2.5;
      }
    }

    return normalizeVector(vector);
  }
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f\s]/gi, ' ')
    .split(/\s+/)
    .map((w) => (w.endsWith('s') && w.length > 4 ? w.slice(0, -1) : w))
    .filter((w) => w.length >= 3);
}

function normalizeVector(vector: number[]): number[] {
  const norm = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0)) || 1;
  return vector.map((v) => v / norm);
}
