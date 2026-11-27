import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialogModule } from '@angular/material/dialog';
import { CampaignGapsPage, CampaignLine, CampaignStatus } from '../../core/api/models/inventories';
import { SessionStore } from '../../core/auth/session-store';
import { lineFixture, profile } from './campaign-fixtures';
import { CampaignGapsTab } from './campaign-gaps-tab';

const GAPS_URL = '/api/v1/campagnes-inventaire/c1/ecarts';

function page(
  rows: CampaignLine[],
  resume?: Partial<CampaignGapsPage['resume']>,
): CampaignGapsPage {
  return {
    data: rows,
    meta: { total: rows.length, page: 1, limit: 20, totalPages: 1 },
    resume: {
      parType: { NON_TROUVE: 0, DEPLACE: rows.length, SURPLUS: 0, ETAT_DIFFERENT: 0 },
      total: rows.length,
      valides: rows.filter((row) => row.ecartValide).length,
      appliques: 0,
      ...resume,
    },
  };
}

describe('CampaignGapsTab', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<CampaignGapsTab>;

  async function render(
    permissions: string[],
    data: CampaignGapsPage,
    statut: CampaignStatus = 'EN_COURS',
  ): Promise<CampaignGapsTab> {
    TestBed.inject(SessionStore).setMe(profile('u1', permissions));
    fixture = TestBed.createComponent(CampaignGapsTab);
    fixture.componentRef.setInput('campaignId', 'c1');
    fixture.componentRef.setInput('statut', statut);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    http.expectOne((req) => req.url === GAPS_URL).flush(data);
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MatDialogModule],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.inject(SessionStore).clear();
  });

  const root = () => fixture.nativeElement as HTMLElement;
  const buttonLabels = () =>
    Array.from(root().querySelectorAll('button')).map((button) => button.textContent?.trim() ?? '');

  it('montre le résumé et propose « Valider » seulement pour un écart non validé', async () => {
    await render(
      ['campagnes-inventaire:read', 'campagnes-inventaire:valider-ecarts'],
      page([
        lineFixture({ id: 'a' }),
        lineFixture({ id: 'b', ecartValide: true, ecartValideLe: '2026-11-04T08:00:00Z' }),
      ]),
    );
    const text = root().textContent ?? '';
    expect(text).toContain('Portable Dell');
    expect(text).toContain('À valider');
    expect(text).toContain('Validé');
    expect(buttonLabels().filter((label) => label === 'Valider').length).toBe(1);
    expect(buttonLabels().some((label) => label.startsWith('Appliquer'))).toBe(false);
  });

  it('n’offre ni validation ni application à un lecteur, ni sur une campagne annulée', async () => {
    await render(['campagnes-inventaire:read'], page([lineFixture({})]));
    expect(buttonLabels()).not.toContain('Valider');
    TestBed.inject(SessionStore).clear();
    fixture.destroy();

    await render(
      [
        'campagnes-inventaire:read',
        'campagnes-inventaire:valider-ecarts',
        'campagnes-inventaire:appliquer-ecarts',
      ],
      page([lineFixture({})]),
      'ANNULEE',
    );
    expect(buttonLabels()).not.toContain('Valider');
    expect(buttonLabels().some((label) => label.startsWith('Appliquer'))).toBe(false);
    expect(root().textContent).toContain('en lecture seule');
  });

  it('ne laisse sélectionner que les écarts validés, et compte ceux qui attendent leur application', async () => {
    const tab = await render(
      ['campagnes-inventaire:read', 'campagnes-inventaire:appliquer-ecarts'],
      page(
        [
          lineFixture({ id: 'a' }),
          lineFixture({ id: 'b', ecartValide: true }),
          lineFixture({ id: 'c', ecartValide: true, ecartAppliqueLe: '2026-11-05T08:00:00Z' }),
        ],
        { valides: 5, appliques: 2 },
      ),
    );
    expect(tab['applicableOnPage']()).toEqual(['b']);
    expect(tab['pendingApplication']()).toBe(3);
    expect(buttonLabels()).toContain('Appliquer tous les écarts validés (3)');
    expect(buttonLabels()).toContain('Appliquer la sélection (0)');
    tab['toggleAll'](true);
    expect([...(tab['selected']() as ReadonlySet<string>)]).toEqual(['b']);
  });

  it('valide un écart par l’API puis recharge la liste et prévient la fiche', async () => {
    const tab = await render(
      ['campagnes-inventaire:read', 'campagnes-inventaire:valider-ecarts'],
      page([lineFixture({ id: 'a' })]),
    );
    let changed = 0;
    tab.changed.subscribe(() => (changed += 1));
    const validating: Promise<void> = tab['validate'](lineFixture({ id: 'a' }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    const request = http.expectOne(`${GAPS_URL}/a/valider`);
    expect(request.request.method).toBe('POST');
    request.flush(lineFixture({ id: 'a', ecartValide: true }));
    await validating;
    await new Promise((resolve) => setTimeout(resolve, 0));
    http
      .expectOne((req) => req.url === GAPS_URL)
      .flush(page([lineFixture({ id: 'a', ecartValide: true })]));
    expect(changed).toBe(1);
  });

  it('affiche appliquées, sans effet et ignorées tels que l’API les renvoie', async () => {
    const tab = await render(
      ['campagnes-inventaire:read', 'campagnes-inventaire:appliquer-ecarts'],
      page([lineFixture({ id: 'b', ecartValide: true })]),
    );
    tab['result'].set({
      appliquees: 2,
      sansEffet: 1,
      ignorees: [{ ligneId: 'x', codeBien: 'INF-0009', code: 'BIEN_DANS_TRANSFERT_ACTIF' }],
    });
    fixture.detectChanges();
    const text = root().textContent ?? '';
    expect(text).toContain('Application terminée');
    expect(text).toContain('2 appliquées');
    expect(text).toContain('1 sans effet');
    expect(text).toContain('1 ignorée');
    expect(text).toContain('INF-0009');
    expect(text).toContain('Bien engagé dans un transfert en cours.');
  });
});
