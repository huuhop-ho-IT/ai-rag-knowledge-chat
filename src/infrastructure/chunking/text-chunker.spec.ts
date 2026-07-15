import { chunkText } from './text-chunker';

describe('chunkText', () => {
  it('returns a single chunk when text is shorter than chunkSize', () => {
    const chunks = chunkText('hello world', 100, 10);
    expect(chunks).toEqual(['hello world']);
  });

  it('returns an empty array for blank input', () => {
    expect(chunkText('   ', 100, 10)).toEqual([]);
  });

  it('splits long text into overlapping chunks', () => {
    const text = 'a'.repeat(250);
    const chunks = chunkText(text, 100, 20);

    expect(chunks.length).toBeGreaterThan(1);
    // every chunk except possibly the last respects the requested size
    chunks.slice(0, -1).forEach((c) => expect(c.length).toBe(100));
  });

  it('throws when overlap is not smaller than chunkSize', () => {
    expect(() => chunkText('abc', 50, 50)).toThrow();
  });
});
