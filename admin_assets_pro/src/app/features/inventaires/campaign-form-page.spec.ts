import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Campaign } from '../../core/api/models/inventories';
import { SessionStore } from '../../core/auth/session-store';
import { campaignFixture, profile } from './campaign-fixtures';
import { CampaignFormPage } from './campaign-form-page';

describe('CampaignFormPage', () => {
  let http: HttpTestingController;

  function configure(id: string | null): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNativeDateAdapter(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap(id ? { id } : {})),
            snapshot: { paramMap: convertToParamMap(id ? { id } : {}) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  }

  const flushLists = () => {
    for (const request of http.match((req) => req.url !== '/api/v1/campagnes-inventaire/c1')) {
      request.flush({ data: [], meta: { total: 0, page: 1, limit: 100, totalPages: 0 } });
    }
  };

  async function render(campaign: Campaign | null): Promise<ComponentFixture<CampaignFormPage>> {
    TestBed.inject(SessionStore).setMe(
      profile('u1', [
        'campagnes-inventaire:read',
        'campagnes-inventaire:create',
        'campagnes-inventaire:update',
        'users:read',
      ]),
    );
    const fixture = TestBed.createComponent(CampaignFormPage);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (campaign) {
      http.expectOne('/api/v1/campagnes-inventaire/c1').flush(campaign);
    }
    flushLists();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    flushLists();
    return fixture;
  }

  afterEach(() => {
    http.verify();
    TestBed.inject(SessionStore).clear();
  });

  describe('création', () => {
    beforeEach(() => configure(null));

    it('prend l’utilisateur courant comme responsable et ne permet l’enregistrement qu’avec libellé et dates', async () => {
      const fixture = await render(null);
      const page = fixture.componentInstance;
      expect(page['model']().responsableId).toBe('u1');
      expect(page['canSave']()).toBe(false);

      page['model'].update((current) => ({
        ...current,
        libelle: 'Inventaire annuel',
        dateDebut: new Date(2026, 10, 2),
        dateFin: new Date(2026, 10, 30),
      }));
      expect(page['canSave']()).toBe(true);
    });

    it('refuse une date de fin avant la date de début', async () => {
      const fixture = await render(null);
      const page = fixture.componentInstance;
      page['model'].update((current) => ({
        ...current,
        libelle: 'Inventaire annuel',
        dateDebut: new Date(2026, 10, 30),
        dateFin: new Date(2026, 10, 2),
      }));
      expect(page['canSave']()).toBe(false);
    });

    it('ajoute un périmètre et un agent, sans doublon', async () => {
      const fixture = await render(null);
      const page = fixture.componentInstance;
      page['scopeDraft'].set({ siteId: 's1', localisationId: '', zoneId: '' });
      page['addScope']();
      page['scopeDraft'].set({ siteId: 's1', localisationId: '', zoneId: '' });
      page['addScope']();
      expect((page['scopes']() as unknown[]).length).toBe(1);
      expect(page['scopeNote']()).toBe('Cet élément est déjà dans le périmètre.');

      page['agentDraft'].set({ userId: 'u2', roleCampagne: 'SUPERVISEUR', zoneId: '' });
      page['addAgent']();
      page['agentDraft'].set({ userId: 'u2', roleCampagne: 'AGENT', zoneId: '' });
      page['addAgent']();
      expect((page['agents']() as unknown[]).length).toBe(1);
      expect(page['agentNote']()).toBe('Cet agent est déjà affecté à cette zone.');
    });
  });

  describe('modification', () => {
    beforeEach(() => configure('c1'));

    it('charge la campagne et ne permet d’enregistrer qu’après un changement', async () => {
      const fixture = await render(campaignFixture());
      const page = fixture.componentInstance;
      expect(page['model']().libelle).toBe('Inventaire annuel');
      expect((page['scopes']() as unknown[]).length).toBe(1);
      expect((page['agents']() as unknown[]).length).toBe(1);
      expect(page['canSave']()).toBe(false);

      page['model'].update((current) => ({ ...current, description: 'Nouveau texte' }));
      expect(page['canSave']()).toBe(true);
    });

    it('verrouille le libellé, la date de début et le périmètre d’une campagne en cours', async () => {
      const fixture = await render(campaignFixture({ statut: 'EN_COURS' }));
      const page = fixture.componentInstance;
      expect(page['identityLocked']()).toBe(true);
      expect(page['scopesLocked']()).toBe(true);
      expect(page['agentsLocked']()).toBe(false);
      const root = fixture.nativeElement as HTMLElement;
      expect(root.textContent).toContain(
        'Le périmètre ne change plus une fois la campagne démarrée.',
      );
    });

    it('ne renvoie que ce qui a changé : l’en-tête seul, sans toucher au périmètre ni aux agents', async () => {
      const fixture = await render(campaignFixture());
      const page = fixture.componentInstance;
      page['model'].update((current) => ({ ...current, dateFin: new Date(2026, 11, 15) }));
      const saving: Promise<void> = page['save']();
      await new Promise((resolve) => setTimeout(resolve, 0));
      const request = http.expectOne('/api/v1/campagnes-inventaire/c1');
      expect(request.request.method).toBe('PATCH');
      expect(request.request.body).toEqual({ version: 3, dateFin: '2026-12-15' });
      request.flush(campaignFixture({ dateFin: '2026-12-15', version: 4 }));
      await saving;
      http.expectNone((req) => req.url.endsWith('/perimetres') || req.url.endsWith('/agents'));
    });

    it('n’offre rien à modifier sur une campagne clôturée', async () => {
      const fixture = await render(campaignFixture({ statut: 'CLOTUREE' }));
      const page = fixture.componentInstance;
      expect(page['notEditable']()).toBe(true);
      page['model'].update((current) => ({ ...current, description: 'Autre' }));
      expect(page['canSave']()).toBe(false);
    });
  });
});
