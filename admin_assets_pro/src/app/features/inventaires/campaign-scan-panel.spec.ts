import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ScanResult } from '../../core/api/models/inventories';
import { SessionStore } from '../../core/auth/session-store';
import { profile } from './campaign-fixtures';
import { CampaignScanPanel } from './campaign-scan-panel';

const SCAN_URL = '/api/v1/campagnes-inventaire/c1/scans';

function result(statutLigne: ScanResult['ligne']['statutLigne'], withAsset = true): ScanResult {
  return {
    ligne: {
      id: 'ln1',
      statutLigne,
      scanneLe: '2026-11-03T09:30:00Z',
      codeScanne: 'INF-0001',
      emplacementConstateId: 'e2',
      etatConstate: null,
      photoDocumentId: null,
    },
    bien: withAsset
      ? {
          id: 'b1',
          codeBien: 'INF-0001',
          designation: 'Portable Dell',
          statut: 'EN_SERVICE',
          etatActuel: 'BON',
          emplacementTheorique: { id: 'e1', code: 'B12', nom: 'Bureau 12' },
        }
      : null,
    avertissements: [],
  };
}

describe('CampaignScanPanel', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<CampaignScanPanel>;

  const flushLists = () => {
    for (const request of http.match((req) => req.url !== SCAN_URL)) {
      request.flush({ data: [], meta: { total: 0, page: 1, limit: 100, totalPages: 0 } });
    }
  };
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    flushLists();
    fixture.detectChanges();
  };

  async function render(): Promise<CampaignScanPanel> {
    TestBed.inject(SessionStore).setMe(
      profile('u2', ['campagnes-inventaire:read', 'campagnes-inventaire:scanner']),
    );
    fixture = TestBed.createComponent(CampaignScanPanel);
    fixture.componentRef.setInput('campaignId', 'c1');
    fixture.detectChanges();
    await settle();
    return fixture.componentInstance;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    flushLists();
    http.verify();
    TestBed.inject(SessionStore).clear();
  });

  function fill(panel: CampaignScanPanel, code: string): void {
    panel['lastLevel'].site = 's1';
    panel['lastLevel'].localisation = 'l1';
    panel['lastLevel'].zone = 'z1';
    panel['model'].set({
      code,
      siteId: 's1',
      localisationId: 'l1',
      zoneId: 'z1',
      emplacementId: 'e2',
      etat: '',
      commentaire: '',
    });
  }

  it('n’enregistre pas sans code ni emplacement', async () => {
    const panel = await render();
    expect(panel['canScan']()).toBe(false);
    panel['model'].update((current) => ({ ...current, code: 'INF-0001' }));
    expect(panel['canScan']()).toBe(false);
    fill(panel, 'INF-0001');
    expect(panel['canScan']()).toBe(true);
  });

  it('affiche tout de suite le résultat d’un bien déplacé, garde le lieu et vide le code', async () => {
    const panel = await render();
    fill(panel, ' INF-0001 ');
    const sending: Promise<void> = panel['submit']();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const request = http.expectOne(SCAN_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ codeBarre: 'INF-0001', emplacementConstateId: 'e2' });
    request.flush(result('DEPLACE'));
    await sending;
    await settle();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Déplacé');
    expect(text).toContain('Portable Dell');
    expect(text).toContain('Bureau 12');
    expect(panel['model']().code).toBe('');
    expect(panel['model']().emplacementId).toBe('e2');
    expect((panel['history']() as unknown[]).length).toBe(1);
  });

  it('dit qu’un code inconnu est enregistré en surplus', async () => {
    const panel = await render();
    fill(panel, 'XXX-9');
    const sending: Promise<void> = panel['submit']();
    await new Promise((resolve) => setTimeout(resolve, 0));
    http.expectOne(SCAN_URL).flush(result('SURPLUS', false));
    await sending;
    await settle();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('enregistré en surplus');
  });

  it('montre le message du 403 d’un agent hors zone, pas une erreur générique', async () => {
    const panel = await render();
    fill(panel, 'INF-0001');
    const sending: Promise<void> = panel['submit']();
    await new Promise((resolve) => setTimeout(resolve, 0));
    http.expectOne(SCAN_URL).flush(
      {
        statusCode: 403,
        error: 'Forbidden',
        message: 'Vous n’êtes pas affecté à la zone de cet emplacement.',
        details: { code: 'ZONE_NON_AFFECTEE' },
        path: SCAN_URL,
        timestamp: '2026-11-03T09:30:00Z',
        requestId: 'r1',
      },
      { status: 403, statusText: 'Forbidden' },
    );
    await sending;
    await settle();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Vous n’êtes pas affecté à la zone de cet emplacement.');
    expect(panel['model']().code).toBe('INF-0001');
  });

  it('envoie la photo en multipart quand il y en a une', async () => {
    const panel = await render();
    fill(panel, 'INF-0001');
    panel['photo'].set(new File(['x'], 'bureau.jpg', { type: 'image/jpeg' }));
    const sending: Promise<void> = panel['submit']();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const request = http.expectOne(SCAN_URL);
    expect(request.request.body instanceof FormData).toBe(true);
    const body = request.request.body as FormData;
    expect(body.get('codeBarre')).toBe('INF-0001');
    expect(body.get('emplacementConstateId')).toBe('e2');
    expect((body.get('photo') as File).name).toBe('bureau.jpg');
    request.flush(result('TROUVE'));
    await sending;
    await settle();
    expect(panel['photo']()).toBeNull();
  });
});
