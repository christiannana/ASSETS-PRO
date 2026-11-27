import { editorError, summarize, toApiValue, toEditorText } from './setting-value';

describe('valeurs de paramètres', () => {
  it('formate la valeur courante pour l’édition', () => {
    expect(toEditorText('STRING', 'XAF')).toBe('XAF');
    expect(toEditorText('NUMBER', 20)).toBe('20');
    expect(toEditorText('JSON', { a: 1 })).toBe('{\n  "a": 1\n}');
  });

  it('résume la valeur sur une ligne', () => {
    expect(summarize({ type: 'BOOLEAN', valeur: true })).toBe('Oui');
    expect(summarize({ type: 'BOOLEAN', valeur: false })).toBe('Non');
    expect(summarize({ type: 'NUMBER', valeur: 15 })).toBe('15');
    expect(summarize({ type: 'JSON', valeur: { '3-4': 1.25 } })).toBe('{"3-4":1.25}');
    const long = summarize({ type: 'JSON', valeur: { texte: 'x'.repeat(100) } });
    expect(long.length).toBe(58);
    expect(long.endsWith('…')).toBe(true);
  });

  it('contrôle la saisie selon le type', () => {
    expect(editorError('STRING', '  ')).toBe('La valeur est obligatoire.');
    expect(editorError('NUMBER', 'abc')).toBe('La valeur doit être un nombre.');
    expect(editorError('NUMBER', '12,5')).toBeNull();
    expect(editorError('JSON', '{')).toBe('JSON invalide.');
    expect(editorError('JSON', '{"a":1}')).toBeNull();
    expect(editorError('BOOLEAN', '')).toBeNull();
  });

  it('envoie à l’API une valeur du bon type', () => {
    expect(toApiValue('STRING', ' xaf ', false)).toBe('xaf');
    expect(toApiValue('NUMBER', '12,5', false)).toBe(12.5);
    expect(toApiValue('BOOLEAN', '', true)).toBe(true);
    expect(toApiValue('JSON', '{"7+":2.25}', false)).toEqual({ '7+': 2.25 });
  });
});
