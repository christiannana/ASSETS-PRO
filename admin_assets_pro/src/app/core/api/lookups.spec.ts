import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LookupService } from './lookups';

describe('LookupService', () => {
  let http: HttpTestingController;
  let lookups: LookupService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    lookups = TestBed.inject(LookupService);
  });

  afterEach(() => http.verify());

  it('charge au plus 100 éléments et retient leurs libellés', async () => {
    const promise = lookups.options('sites');
    const request = http.expectOne((req) => req.url === '/api/v1/sites');
    expect(request.request.params.get('limit')).toBe('100');
    request.flush({
      data: [
        { id: 's1', code: 'SIEGE', nom: 'Siège' },
        { id: 's2', code: 'DEPOT', nom: 'Dépôt' },
      ],
      meta: { total: 2, page: 1, limit: 100, totalPages: 1 },
    });
    expect(await promise).toEqual([
      { value: 's1', label: 'SIEGE — Siège' },
      { value: 's2', label: 'DEPOT — Dépôt' },
    ]);
    expect(lookups.labelOf('sites', 's2')).toBe('DEPOT — Dépôt');
  });

  it('transmet les filtres à l’API', async () => {
    const promise = lookups.options('localisations', { siteId: 's1' });
    const request = http.expectOne((req) => req.url === '/api/v1/localisations');
    expect(request.request.params.get('siteId')).toBe('s1');
    request.flush({ data: [], meta: { total: 0, page: 1, limit: 100, totalPages: 0 } });
    expect(await promise).toEqual([]);
  });

  it('rend une liste vide plutôt que de planter si l’API échoue', async () => {
    const promise = lookups.options('zones');
    http.expectOne((req) => req.url === '/api/v1/zones').flush(null, { status: 500, statusText: 'Erreur' });
    expect(await promise).toEqual([]);
  });

  it('demande une seule fois un libellé absent de la première liste', async () => {
    const promise = lookups.ensure('sites', ['s1', 's9']);
    http.expectOne((req) => req.url === '/api/v1/sites').flush({
      data: [{ id: 's1', code: 'SIEGE', nom: 'Siège' }],
      meta: { total: 101, page: 1, limit: 100, totalPages: 2 },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    http.expectOne('/api/v1/sites/s9').flush({ id: 's9', code: 'LOINTAIN', nom: 'Site lointain' });
    await promise;
    expect(lookups.labelOf('sites', 's1')).toBe('SIEGE — Siège');
    expect(lookups.labelOf('sites', 's9')).toBe('LOINTAIN — Site lointain');

    await lookups.ensure('sites', ['s9']);
    http.expectNone('/api/v1/sites/s9');
  });
});
