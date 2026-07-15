import { MockEmbeddingProvider } from './mock-embedding.provider';

describe('MockEmbeddingProvider', () => {
  const provider = new MockEmbeddingProvider();

  it('produces a vector of the configured dimensionality', async () => {
    const vector = await provider.embed('hello world');
    expect(vector).toHaveLength(provider.dimensions);
  });

  it('is deterministic for identical input', async () => {
    const a = await provider.embed('what is your refund policy?');
    const b = await provider.embed('what is your refund policy?');
    expect(a).toEqual(b);
  });

  it('keeps related wording closer than unrelated wording', async () => {
    const doc = await provider.embed('refund policy allows customers to request a full refund within 30 days');
    const related = await provider.embed('How long do refunds take?');
    const unrelated = await provider.embed('What is the capital of France?');

    const dist = (a: number[], b: number[]) => {
      let dot = 0;
      for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
      return 1 - dot; // cosine distance for unit vectors
    };

    expect(dist(doc, related)).toBeLessThan(dist(doc, unrelated));
  });
});
