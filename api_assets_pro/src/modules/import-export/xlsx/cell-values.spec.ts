import { cleanText, readCell } from './cell-values';

describe('readCell', () => {
  it('lit les types simples', () => {
    expect(readCell('  Dell  ')).toEqual({ kind: 'text', value: 'Dell' });
    expect(readCell(12.5)).toEqual({ kind: 'number', value: 12.5 });
    expect(readCell(true)).toEqual({ kind: 'boolean', value: true });
    expect(readCell(null)).toEqual({ kind: 'empty' });
    expect(readCell(undefined)).toEqual({ kind: 'empty' });
    expect(readCell('   ')).toEqual({ kind: 'empty' });
  });

  it('convertit une date en AAAA-MM-JJ (UTC, sans décalage de fuseau)', () => {
    expect(readCell(new Date('2025-03-15T00:00:00.000Z'))).toEqual({
      kind: 'date',
      value: '2025-03-15',
    });
    expect(readCell(new Date('invalid')).kind).toBe('error');
  });

  it('lit le texte riche, les liens et le résultat des formules', () => {
    expect(readCell({ richText: [{ text: 'Lap' }, { text: 'top' }] })).toEqual({
      kind: 'text',
      value: 'Laptop',
    });
    expect(readCell({ text: 'site', hyperlink: 'http://x' })).toEqual({
      kind: 'text',
      value: 'site',
    });
    expect(readCell({ formula: 'A1*2', result: 4 })).toEqual({
      kind: 'number',
      value: 4,
    });
    expect(readCell({ formula: 'A1*2' }).kind).toBe('error');
  });

  it('signale les erreurs de cellule et les types inconnus', () => {
    expect(readCell({ error: '#DIV/0!' }).kind).toBe('error');
    expect(readCell(Number.NaN).kind).toBe('error');
    expect(readCell(Symbol('x')).kind).toBe('error');
  });

  it('retire les caractères de contrôle (NUL refusé par PostgreSQL)', () => {
    expect(cleanText('a\u0000b\u0007c')).toBe('abc');
    expect(readCell('\u0000\u0001')).toEqual({ kind: 'empty' });
    expect(cleanText('ligne1\nligne2\t')).toBe('ligne1\nligne2');
  });
});
