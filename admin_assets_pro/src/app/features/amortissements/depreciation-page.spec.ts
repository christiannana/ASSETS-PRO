import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessionStore } from '../../core/auth/session-store';
import { Confirmer, ConfirmOptions } from '../../core/ui/confirm-dialog';
import { DepreciationPage } from './depreciation-page';
import { pageFixture, profile, resultFixture, rowFixture } from './depreciation-fixtures';

const YEAR = new Date().getFullYear();
const LIST = '/api/v1/amortissements';
const CALCULATE = '/api/v1/amortissements/calculer';

const READER = [
  'amortissements:read',
  'sites:read',
  'categories-biens:read',
  'centres-couts:read',
  'biens:read',
];
const MANAGER = [
  ...READER,
  'amortissements:calculer',
  'amortissements:verrouiller',
  'import-export:exporter',
];

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Remplace le dialogue : exécute l'action comme le ferait le bouton de confirmation. */
class FakeConfirmer {
  asked: ConfirmOptions[] = [];

  async ask(options: ConfirmOptions): Promise<boolean> {
    this.asked.push(options);
    try {
      await options.action();
      return true;
    } catch {
      return false;
    }
  }
}

describe('DepreciationPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<DepreciationPage>;
  let confirmer: FakeConfirmer;

  beforeEach(() => {
    confirmer = new FakeConfirmer();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Confirmer, useValue: confirmer },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    flushLookups();
    http.verify();
    TestBed.inject(SessionStore).clear();
  });

  function flushLookups(): void {
    for (const request of http.match((req) =>
      /\/(sites|categories-biens|centres-couts)$/.test(req.url),
    )) {
      request.flush({ data: [], meta: { total: 0, page: 1, limit: 100, totalPages: 0 } });
    }
  }

  async function render(permissions: string[], data = pageFixture()): Promise<DepreciationPage> {
    TestBed.inject(SessionStore).setMe(profile(permissions));
    fixture = TestBed.createComponent(DepreciationPage);
    fixture.detectChanges();
    await tick();
    flushLookups();
    http.expectOne((req) => req.url === LIST && req.method === 'GET').flush(data);
    await tick();
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  const root = () => fixture.nativeElement as HTMLElement;
  const compact = () => (root().textContent ?? '').replace(/\s+/g, '');
  const buttons = () =>
    Array.from(root().querySelectorAll('app-page-header button')).map(
      (b) => b.textContent?.trim() ?? '',
    );

  it('affiche les totaux de l’API, pas la somme de la page, et les ventilations', async () => {
    await render(READER);
    const text = compact();
    expect(text).toContain('11900000,00');
    expect(text).toContain('15400000,00');
    expect(text).toContain('31000000,00');
    expect(text).toContain('Totauxdetouteslesligne');
    expect(text).toContain('INFO—Informatique');
    expect(text).toContain('Sanscentredecoûts');
    expect(root().querySelectorAll('tbody tr').length).toBeGreaterThan(1);
    expect(root().textContent).toContain('INF-0001');
    expect(root().textContent).toContain('42 lignes');
  });

  it('envoie l’exercice en cours et le tri par code', async () => {
    await render(READER);
    // Une seule requête de liste a été faite, avec exercice et tri.
    // (expectOne l'a consommée : on revérifie les paramètres via un nouveau rendu.)
    TestBed.inject(SessionStore).clear();
    fixture.destroy();
    TestBed.inject(SessionStore).setMe(profile(READER));
    fixture = TestBed.createComponent(DepreciationPage);
    fixture.detectChanges();
    await tick();
    flushLookups();
    const request = http.expectOne((req) => req.url === LIST);
    expect(request.request.params.get('exercice')).toBe(String(YEAR));
    expect(request.request.params.get('sort')).toBe('codeBien:asc');
    expect(request.request.params.get('limit')).toBe('20');
    request.flush(pageFixture());
    await tick();
  });

  it('ne montre aucun bouton d’action à un auditeur sans droit d’écriture', async () => {
    await render(READER);
    expect(buttons()).toEqual([]);
  });

  it('propose export, simulation, calcul et verrouillage avec les droits', async () => {
    await render(MANAGER);
    expect(buttons()).toEqual([
      'Exporter (Excel)',
      'Simuler',
      'Calculer',
      'Verrouiller l’exercice',
    ]);
  });

  it('masque un filtre dont la liste de choix est interdite', async () => {
    await render(['amortissements:read']);
    const labels = Array.from(root().querySelectorAll('app-filter-select mat-label')).map((l) =>
      l.textContent?.trim(),
    );
    expect(labels).toEqual(['Verrouillage']);
  });

  it('simule sans rien écrire : corps « simulation: true », bandeau explicite, pas de rechargement', async () => {
    const page = await render(MANAGER);
    const running: Promise<void> = page['simulate']();
    await tick();
    const request = http.expectOne(CALCULATE);
    expect(request.request.body).toEqual({ exercice: YEAR, simulation: true });
    request.flush(resultFixture({ exercice: YEAR }));
    await running;
    fixture.detectChanges();
    expect(root().textContent).toContain('Simulation : rien n’a été enregistré');
    expect(root().textContent).toContain('Ignorées');
    expect(confirmer.asked.length).toBe(0);
  });

  it('calcule après confirmation, annonce l’enregistrement et recharge la liste', async () => {
    const page = await render(MANAGER);
    page['setFilter']('siteId', 's1');
    await tick();
    http.expectOne((req) => req.url === LIST).flush(pageFixture());
    const running: Promise<void> = page['calculate']();
    await tick();
    const request = http.expectOne(CALCULATE);
    expect(request.request.body).toEqual({ exercice: YEAR, simulation: false, siteId: 's1' });
    request.flush(resultFixture({ exercice: YEAR, simulation: false, calcules: 41 }));
    await running;
    await tick();
    http.expectOne((req) => req.url === LIST).flush(pageFixture());
    fixture.detectChanges();
    expect(confirmer.asked[0].title).toContain(`Calculer l’exercice ${YEAR}`);
    expect(confirmer.asked[0].message).toContain('le site');
    expect(root().textContent).toContain('Calcul enregistré');
    expect(root().textContent).not.toContain('rien n’a été enregistré');
  });

  it('affiche « Cet exercice est verrouillé » quand l’API refuse le calcul (409)', async () => {
    const page = await render(MANAGER);
    const running: Promise<void> = page['calculate']();
    await tick();
    http.expectOne(CALCULATE).flush(
      {
        statusCode: 409,
        error: 'Conflict',
        message: `L’exercice ${YEAR} est verrouillé : aucune ligne ne peut être recalculée.`,
        details: { code: 'EXERCICE_VERROUILLE' },
        path: CALCULATE,
        timestamp: '2026-11-03T09:30:00Z',
        requestId: 'r1',
      },
      { status: 409, statusText: 'Conflict' },
    );
    await running;
    fixture.detectChanges();
    expect(root().textContent).toContain('Cet exercice est verrouillé');
    expect(root().textContent).not.toContain('Calcul enregistré');
  });

  it('verrouille l’exercice entier après confirmation', async () => {
    const page = await render(MANAGER);
    const locking: Promise<void> = page['lock']();
    await tick();
    const request = http.expectOne(
      `${CALCULATE.replace('calculer', '')}exercices/${YEAR}/verrouiller`,
    );
    expect(request.request.method).toBe('POST');
    request.flush({ exercice: YEAR, verrouilles: 40, dejaVerrouilles: 2, total: 42 });
    await locking;
    await tick();
    http
      .expectOne((req) => req.url === LIST)
      .flush(pageFixture([rowFixture({ verrouille: true })]));
    await tick();
    fixture.detectChanges();
    expect(confirmer.asked[0].danger).toBe(true);
    expect(confirmer.asked[0].message).toContain('quels que soient les filtres');
    expect(root().textContent).toContain('Cet exercice est verrouillé');
    expect(root().textContent).toContain('Verrouillée');
  });

  it('retire le résultat d’un calcul quand on regarde un autre exercice', async () => {
    const page = await render(MANAGER);
    const running: Promise<void> = page['simulate']();
    await tick();
    http.expectOne(CALCULATE).flush(resultFixture({ exercice: YEAR }));
    await running;
    fixture.detectChanges();
    expect(root().querySelector('app-depreciation-run-panel')).not.toBeNull();
    page['onExercice'](YEAR - 1);
    await tick();
    http.expectOne((req) => req.url === LIST).flush(pageFixture());
    fixture.detectChanges();
    expect(root().querySelector('app-depreciation-run-panel')).toBeNull();
  });

  it('télécharge l’export de l’exercice sans la recherche', async () => {
    const page = await render(MANAGER);
    page['searchText'].set('dell');
    page['search'].set('dell');
    await tick();
    http.expectOne((req) => req.url === LIST).flush(pageFixture());
    URL.createObjectURL = () => 'blob:test';
    URL.revokeObjectURL = () => undefined;
    const exporting: Promise<void> = page['exportSheet']();
    await tick();
    const request = http.expectOne(
      (req) => req.url === '/api/v1/import-export/amortissements/exporter',
    );
    expect(request.request.params.get('exercice')).toBe(String(YEAR));
    expect(request.request.params.has('search')).toBe(false);
    request.flush(new Blob(['x']));
    await exporting;
  });
});
