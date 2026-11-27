import { toHttpParams } from './http-params';

describe('toHttpParams', () => {
  it('ignore les valeurs vides', () => {
    const params = toHttpParams({ search: '', page: 1, siteId: null, actif: false, sort: undefined });
    expect(params.get('search')).toBeNull();
    expect(params.get('siteId')).toBeNull();
    expect(params.get('sort')).toBeNull();
    expect(params.get('page')).toBe('1');
    expect(params.get('actif')).toBe('false');
  });
});
