import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Campaign, CampaignStatus } from '../../core/api/models/inventories';
import { SessionStore } from '../../core/auth/session-store';
import { campaignFixture, profile } from './campaign-fixtures';
import { CampaignDetailPage } from './campaign-detail-page';

const MANAGER = [
  'campagnes-inventaire:read',
  'campagnes-inventaire:update',
  'campagnes-inventaire:demarrer',
  'campagnes-inventaire:cloturer',
  'campagnes-inventaire:delete',
  'campagnes-inventaire:scanner',
  'campagnes-inventaire:valider-ecarts',
  'campagnes-inventaire:appliquer-ecarts',
  'import-export:exporter',
];

describe('CampaignDetailPage', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: 'c1' })),
            snapshot: { paramMap: convertToParamMap({ id: 'c1' }) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.inject(SessionStore).clear();
  });

  async function render(permissions: string[], campaign: Campaign): Promise<HTMLElement> {
    TestBed.inject(SessionStore).setMe(profile('u1', permissions));
    const fixture = TestBed.createComponent(CampaignDetailPage);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    http.expectOne('/api/v1/campagnes-inventaire/c1').flush(campaign);
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    // Les onglets lazy ne chargent rien tant qu'on ne les ouvre pas ; la synthèse seule est active.
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const buttons = (root: HTMLElement) =>
    Array.from(root.querySelectorAll('.actions button')).map(
      (button) => button.textContent?.trim() ?? '',
    );
  const tabs = (root: HTMLElement) =>
    Array.from(root.querySelectorAll('[role="tab"]')).map((tab) => tab.textContent?.trim());

  it('propose à une campagne planifiée : rapport, modifier, démarrer, annuler, supprimer', async () => {
    const root = await render(MANAGER, campaignFixture());
    expect(buttons(root)).toEqual([
      'Rapport Excel',
      'Modifier',
      'Démarrer',
      'Annuler la campagne',
      'Supprimer',
    ]);
    expect(tabs(root)).toEqual(['Synthèse']);
  });

  it('propose à une campagne en cours : clôturer, et ouvre les onglets de suivi et le scanner', async () => {
    const root = await render(
      MANAGER,
      campaignFixture({
        statut: 'EN_COURS',
        avancement: {
          total: 40,
          traitees: 10,
          tauxCouverture: 25,
          surplus: 0,
          parStatut: {
            A_VERIFIER: 30,
            TROUVE: 8,
            NON_TROUVE: 0,
            DEPLACE: 2,
            SURPLUS: 0,
            ETAT_DIFFERENT: 0,
          },
        },
      }),
    );
    expect(buttons(root)).toEqual(['Rapport Excel', 'Modifier', 'Clôturer', 'Annuler la campagne']);
    expect(tabs(root)).toEqual(['Synthèse', 'Avancement', 'Lignes', 'Écarts', 'Scanner']);
    expect(root.textContent).toContain('10 / 40 biens traités');
    expect(root.textContent).toContain('30 ligne(s) restent à vérifier.');
  });

  it('ne propose rien d’écriture sur une campagne clôturée ; les écarts restent consultables', async () => {
    for (const statut of ['CLOTUREE'] as CampaignStatus[]) {
      const root = await render(MANAGER, campaignFixture({ statut }));
      expect(buttons(root)).toEqual(['Rapport Excel']);
      expect(tabs(root)).toEqual(['Synthèse', 'Avancement', 'Lignes', 'Écarts']);
      TestBed.inject(SessionStore).clear();
    }
  });

  it('montre la fiche en lecture seule à un auditeur, sans scanner ni action', async () => {
    const root = await render(
      ['campagnes-inventaire:read'],
      campaignFixture({ statut: 'EN_COURS' }),
    );
    expect(buttons(root)).toEqual([]);
    expect(tabs(root)).toEqual(['Synthèse', 'Avancement', 'Lignes', 'Écarts']);
    const text = root.textContent ?? '';
    expect(text).toContain('INV-2026-0001');
    expect(text).toContain('Inventaire annuel');
    expect(text.replace(/\s+/g, ' ')).toContain('Siège › Bâtiment A');
    expect(text).toContain('Moussa Diallo');
  });

  it('donne le scanner à un agent affecté sans droit d’écriture', async () => {
    const root = await render(
      ['campagnes-inventaire:read', 'campagnes-inventaire:scanner'],
      campaignFixture({ statut: 'EN_COURS' }),
    );
    expect(buttons(root)).toEqual([]);
    expect(tabs(root)).toContain('Scanner');
  });
});
