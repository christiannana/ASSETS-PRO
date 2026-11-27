import { generateOpaqueToken, hashToken, safeEqualHex } from './token-hash';

describe('token hashing', () => {
  it('hashes a token with SHA-256 (hex) without keeping the raw value', () => {
    const digest = hashToken('jeton-secret');
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(digest).not.toContain('jeton-secret');
    expect(hashToken('jeton-secret')).toBe(digest);
    expect(hashToken('jeton-secret2')).not.toBe(digest);
  });

  it('compares digests in constant time', () => {
    const digest = hashToken('a');
    expect(safeEqualHex(digest, hashToken('a'))).toBe(true);
    expect(safeEqualHex(digest, hashToken('b'))).toBe(false);
    expect(safeEqualHex(digest, digest.slice(0, 10))).toBe(false);
    expect(safeEqualHex('', '')).toBe(false);
  });

  it('generates unique URL-safe tokens of 256 bits', () => {
    const tokens = new Set(
      Array.from({ length: 50 }, () => generateOpaqueToken()),
    );
    expect(tokens.size).toBe(50);
    for (const token of tokens) {
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    }
  });
});
