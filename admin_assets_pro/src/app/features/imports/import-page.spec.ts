import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessionStore } from '../../core/auth/session-store';
import { Confirmer, ConfirmOptions } from '../../core/ui/confirm-dialog';
import { jobFixture, profile } from './import-fixtures';
import { ImportPage } from './import-page';

const MODELE = '/api/v1/import-export/biens/modele';
const IMPORTER = '/api/v1/import-export/biens/importer';
const JOB = (id: string) => `/api/v1/import-export/jobs/${id}`;

const IMPORTER_PERMS = ['import-export:importer'];
const EXPORTER_PERMS = ['import-export:exporter'];
const MANAGER = ['import-export:importer', 'import-export:exporter', 'biens:read'];

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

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

describe('ImportPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<ImportPage>;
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
    http.verify();
    TestBed.inject(SessionStore).clear();
  });

  async function render(permissions: string[]): Promise<ImportPage> {
    TestBed.inject(SessionStore).setMe(profile(permissions));
    fixture = TestBed.createComponent(ImportPage);
    fixture.detectChanges();
    await tick();
    return fixture.componentInstance;
  }

  const root = () => fixture.nativeElement as HTMLElement;
  const compact = () => (root().textContent ?? '').replace(/\s+/g, '');

  it('montre le formulaire d’import au gestionnaire', async () => {
    await render(MANAGER);
    expect(compact()).toContain('Lancerunimport');
    expect(compact()).toContain('Téléchargerlemodèle');
    expect(compact()).toContain('Ouvrirunjob');
  });

  it('explique à l’auditeur que seuls les exports sont accessibles', async () => {
    await render(EXPORTER_PERMS);
    expect(compact()).toContain('peutexporter,maispasimporter');
    expect(compact()).not.toContain('Lancerunimport');
    expect(root().querySelector('app-page-header button')).toBeNull();
  });

  it('télécharge le modèle Excel', async () => {
    await render(IMPORTER_PERMS);
    const button = Array.from(root().querySelectorAll('app-page-header button')).find((el) =>
      (el.textContent ?? '').includes('Télécharger'),
    ) as HTMLButtonElement;
    button.click();
    await tick();
    const req = http.expectOne(MODELE);
    expect(req.request.method).toBe('GET');
    req.flush(new Blob(['xlsx']));
    await tick();
  });

  it('simule sans confirmation et affiche qu’aucun bien n’a été créé', async () => {
    const page = await render(IMPORTER_PERMS);
    const file = new File(['x'], 'mauvais.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    page['file'].set(file);
    page['mode'].set('SIMULATION');
    fixture.detectChanges();
    const pending = page['launch']();
    await tick();
    const req = http.expectOne(IMPORTER);
    expect(req.request.method).toBe('POST');
    const body = req.request.body as FormData;
    expect(body.get('mode')).toBe('SIMULATION');
    expect(body.get('partiel')).toBe('false');
    expect(body.get('genererCodesBarres')).toBe('true');
    req.flush(
      jobFixture({
        mode: 'SIMULATION',
        statut: 'ECHEC',
        totalLignes: 1,
        lignesOk: 0,
        lignesErreur: 1,
      }),
    );
    await pending;
    await tick();
    fixture.detectChanges();
    expect(confirmer.asked).toEqual([]);
    expect(compact()).toContain('Simulation:aucunbienn’aétécréé');
    expect(compact()).toContain('designation');
  });

  it('demande confirmation avant une exécution et envoie partiel + codes-barres', async () => {
    const page = await render(IMPORTER_PERMS);
    const file = new File(['x'], 'biens.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    page['file'].set(file);
    page['mode'].set('EXECUTION');
    page['partiel'].set(true);
    page['genererCodesBarres'].set(false);
    fixture.detectChanges();
    const pending = page['launch']();
    await tick();
    expect(confirmer.asked).toHaveLength(1);
    expect(confirmer.asked[0].confirmLabel).toBe('Exécuter');
    const req = http.expectOne(IMPORTER);
    const body = req.request.body as FormData;
    expect(body.get('mode')).toBe('EXECUTION');
    expect(body.get('partiel')).toBe('true');
    expect(body.get('genererCodesBarres')).toBe('false');
    req.flush(
      jobFixture({
        mode: 'EXECUTION',
        statut: 'TERMINE',
        totalLignes: 2,
        lignesOk: 2,
        lignesErreur: 0,
        rapportErreurs: [],
      }),
    );
    await pending;
    await tick();
    fixture.detectChanges();
    expect(compact()).toContain('Importterminé:lesbiensontétécréés');
  });

  it('ouvre un job par identifiant', async () => {
    const page = await render(IMPORTER_PERMS);
    const id = '22222222-2222-4222-8222-222222222222';
    page['jobIdInput'].set(id);
    const pending = page['openJob']();
    await tick();
    http.expectOne(JOB(id)).flush(jobFixture({ id, mode: 'EXECUTION', statut: 'PARTIEL' }));
    await pending;
    await tick();
    fixture.detectChanges();
    expect(compact()).toContain('Importpartiel');
  });

  it('charge le job signalé par un 422 fichier illisible', async () => {
    const page = await render(IMPORTER_PERMS);
    const id = '33333333-3333-4333-8333-333333333333';
    page['file'].set(
      new File(['x'], 'cassé.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    );
    page['mode'].set('SIMULATION');
    const pending = page['launch']();
    await tick();
    http.expectOne(IMPORTER).flush(
      {
        message: 'Colonnes manquantes.',
        details: { code: 'COLONNES_MANQUANTES', jobId: id },
      },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await tick();
    http.expectOne(JOB(id)).flush(
      jobFixture({
        id,
        statut: 'ECHEC',
        totalLignes: 0,
        lignesOk: 0,
        lignesErreur: 0,
        rapportErreurs: [{ ligne: 0, colonne: 'en-tête', message: 'Colonnes manquantes.' }],
      }),
    );
    await pending;
    await tick();
    fixture.detectChanges();
    expect(compact()).toContain('Colonnesmanquantes');
  });
});
