import { parentChainContains } from './parent-cycle';

describe('parentChainContains', () => {
  it('détecte un cycle lorsque le bien figure parmi les ascendants', () => {
    expect(parentChainContains(['parent', 'bien'], 'bien')).toBe(true);
    expect(parentChainContains(['parent', 'racine'], 'bien')).toBe(false);
    expect(parentChainContains(['bien'], 'bien')).toBe(true);
  });
});
