import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { provideRouter } from '@angular/router';
import { CampaignListItem } from '../../core/api/models/inventories';
import { SessionStore } from '../../core/auth/session-store';
import { campaignFixture, profile } from './campaign-fixtures';
import { CampaignsListPage } from './campaigns-list-page';

function item(patch: Partial<CampaignListItem>): CampaignListItem {
  const { perimetres, agents, documents, avancement, ...header } = campaignFixture();
  void perimetres;
  void agents;
  void documents;
  void avancement;
  return { ...header, nombreLignes: 40, nombreTraitees: 10, tauxCouverture: 25, ...patch };
}

describe('CampaignsListPage', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNativeDateAdapter(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.inject(SessionStore).clear();
  });

  async function render(permissions: string[], rows: CampaignListItem[]): Promise<HTMLElement> {
    TestBed.inject(SessionStore).setMe(profile('u1', permissions));
    const fixture = TestBed.createComponent(CampaignsListPage);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const request = http.expectOne((req) => req.url === '/api/v1/campagnes-inventaire');
    expect(request.request.params.get('sort')).toBe('dateDebut:desc');
    expect(request.request.params.get('page')).toBe('1');
    request.flush({ data: rows, meta: { total: rows.length, page: 1, limit: 20, totalPages: 1 } });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('liste les campagnes avec code, statut, période, responsable et avancement', async () => {
    const root = await render(
      ['campagnes-inventaire:read'],
      [
        item({}),
        item({
          id: 'c2',
          code: 'INV-2026-0002',
          libelle: 'Inventaire des véhicules',
          statut: 'EN_COURS',
          nombreLignes: 0,
          nombreTraitees: 0,
          tauxCouverture: 0,
        }),
      ],
    );
    const text = root.textContent ?? '';
    expect(text).toContain('INV-2026-0001');
    expect(text).toContain('Planifiée');
    expect(text).toContain('En cours');
    expect(text).toContain('02/11/2026 → 30/11/2026');
    expect(text).toContain('Awa Martin');
    expect(text).toContain('10 / 40');
    expect(root.querySelectorAll('tr.mat-mdc-row').length).toBe(2);
    expect(root.querySelectorAll('[role="progressbar"]').length).toBe(1);
  });

  it('ne propose « Nouvelle campagne » qu’avec campagnes-inventaire:create', async () => {
    const reader = await render(['campagnes-inventaire:read'], [item({})]);
    expect(reader.textContent).not.toContain('Nouvelle campagne');
    TestBed.inject(SessionStore).clear();

    const creator = await render(
      ['campagnes-inventaire:read', 'campagnes-inventaire:create'],
      [item({})],
    );
    expect(creator.textContent).toContain('Nouvelle campagne');
  });

  it('dit qu’il n’y a rien quand la liste est vide', async () => {
    const root = await render(['campagnes-inventaire:read'], []);
    expect(root.textContent).toContain('Aucune campagne d’inventaire pour le moment.');
  });
});
