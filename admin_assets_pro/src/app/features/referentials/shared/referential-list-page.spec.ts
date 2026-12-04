import { Component } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Me } from '../../../core/api/models/auth';
import { SessionStore } from '../../../core/auth/session-store';
import { ReferentialConfig } from './referential-config';
import { ReferentialListPage } from './referential-list-page';

interface Thing {
  id: string;
  code: string;
}

@Component({ selector: 'app-thing-form', template: '<p>formulaire</p>' })
class ThingForm {}

const CONFIG: ReferentialConfig<Thing> = {
  path: '/things',
  resource: 'things',
  title: 'Choses',
  subtitle: 'Des choses.',
  singular: 'Chose',
  feminine: true,
  describe: (item) => `la chose ${item.code}`,
  form: ThingForm,
  filters: [{ key: 'actif', label: 'État', options: [{ value: 'true', label: 'Actifs' }] }],
  columns: [{ key: 'code', label: 'Code', sort: 'code', cell: (row) => ({ text: row.code }) }],
};

function profile(permissions: string[]): Me {
  return {
    id: 'u1',
    matricule: null,
    nom: 'Nana',
    prenom: 'Christian',
    email: 'c@example.test',
    telephone: null,
    serviceId: null,
    actif: true,
    doitChangerMdp: false,
    derniereConnexion: null,
    roles: [],
    permissions,
    sitesAccessibles: { tous: true, sites: [] },
  };
}

const page = (data: Thing[], total = data.length) => ({
  data,
  meta: { total, page: 1, limit: 20, totalPages: 1 },
});

describe('ReferentialListPage', () => {
  let http: HttpTestingController;

  function render(permissions: string[]): ComponentFixture<ReferentialListPage<Thing>> {
    TestBed.inject(SessionStore).setMe(profile(permissions));
    const fixture = TestBed.createComponent<ReferentialListPage<Thing>>(ReferentialListPage);
    fixture.componentRef.setInput('config', CONFIG);
    fixture.detectChanges();
    return fixture;
  }

  async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
    // `whenStable` attendrait la requête en cours : on laisse seulement les effets et le resource démarrer.
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.inject(SessionStore).clear();
  });

  it('demande la première page à l’API et affiche les lignes', async () => {
    const fixture = render(['things:read']);
    await settle(fixture);
    const request = http.expectOne((req) => req.url === '/api/v1/things');
    expect(request.request.params.get('page')).toBe('1');
    expect(request.request.params.get('limit')).toBe('20');
    expect(request.request.params.has('search')).toBe(false);
    request.flush(page([{ id: '1', code: 'AAA' }, { id: '2', code: 'BBB' }]));
    await settle(fixture);

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('AAA');
    expect(text).toContain('BBB');
  });

  it('n’affiche aucune action d’écriture à un profil en lecture seule', async () => {
    const fixture = render(['things:read']);
    await settle(fixture);
    http.expectOne((req) => req.url === '/api/v1/things').flush(page([{ id: '1', code: 'AAA' }]));
    await settle(fixture);

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).not.toContain('Nouveau');
    expect(root.querySelector('[aria-label="Modifier"]')).toBeNull();
    expect(root.querySelector('[aria-label="Supprimer"]')).toBeNull();
  });

  it('propose création, modification et suppression avec les droits d’écriture', async () => {
    const fixture = render(['things:read', 'things:create', 'things:update', 'things:delete']);
    await settle(fixture);
    http.expectOne((req) => req.url === '/api/v1/things').flush(page([{ id: '1', code: 'AAA' }]));
    await settle(fixture);

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Nouveau');
    root.querySelector<HTMLButtonElement>('[aria-label="Actions pour 1"]')?.click();
    fixture.detectChanges();
    expect(root.querySelector('[aria-label="Modifier"]')).not.toBeNull();
    expect(root.querySelector('[aria-label="Supprimer"]')).not.toBeNull();
  });

  it('attend 300 ms avant de lancer la recherche, puis revient à la page 1', async () => {
    vi.useFakeTimers();
    try {
      const fixture = render(['things:read']);
      await vi.advanceTimersByTimeAsync(0);
      http.expectOne((req) => req.url === '/api/v1/things').flush(page([]));
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();

      const input = (fixture.nativeElement as HTMLElement).querySelector('input[type="search"], input') as HTMLInputElement;
      input.value = 'siege';
      input.dispatchEvent(new Event('input'));
      await vi.advanceTimersByTimeAsync(200);
      http.expectNone((req) => req.url === '/api/v1/things');

      await vi.advanceTimersByTimeAsync(150);
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(0);
      const request = http.expectOne((req) => req.url === '/api/v1/things');
      expect(request.request.params.get('search')).toBe('siege');
      expect(request.request.params.get('page')).toBe('1');
      request.flush(page([]));
    } finally {
      vi.useRealTimers();
    }
  });
});
