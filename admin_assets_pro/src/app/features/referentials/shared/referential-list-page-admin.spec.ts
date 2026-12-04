import { Component } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { Me } from '../../../core/api/models/auth';
import { SessionStore } from '../../../core/auth/session-store';
import { ReferentialConfig } from './referential-config';
import { ReferentialListPage } from './referential-list-page';

interface Person {
  key: string;
  name: string;
  active: boolean;
  deleted: boolean;
}

@Component({ selector: 'app-person-form', template: '<p>formulaire</p>' })
class PersonForm {}

const CONFIG: ReferentialConfig<Person> = {
  path: '/people',
  resource: 'people',
  title: 'Personnes',
  subtitle: 'Des personnes.',
  singular: 'Personne',
  feminine: true,
  describe: (item) => `la personne ${item.name}`,
  form: PersonForm,
  idOf: (row) => row.key,
  softDeleted: (row) => row.deleted,
  restorable: true,
  deletable: (row, actor) => row.key !== actor.userId,
  filters: [],
  commands: [
    {
      id: 'activer',
      icon: 'check_circle',
      label: 'Activer',
      permission: 'update',
      visible: (row) => !row.active,
      run: (api, row) => firstValueFrom(api.post(`/people/${row.key}/activer`, {})),
      success: (row) => `${row.name} activée`,
    },
  ],
  columns: [{ key: 'name', label: 'Nom', cell: (row) => ({ text: row.name }) }],
};

function profile(permissions: string[]): Me {
  return {
    id: 'me',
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

const person = (key: string, patch: Partial<Person> = {}): Person => ({
  key,
  name: `Personne ${key}`,
  active: true,
  deleted: false,
  ...patch,
});

const page = (data: Person[]) => ({ data, meta: { total: data.length, page: 1, limit: 20, totalPages: 1 } });

describe('ReferentialListPage — actions d’administration', () => {
  let http: HttpTestingController;

  async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }

  async function render(permissions: string[], rows: Person[]): Promise<ComponentFixture<ReferentialListPage<Person>>> {
    TestBed.inject(SessionStore).setMe(profile(permissions));
    const fixture = TestBed.createComponent<ReferentialListPage<Person>>(ReferentialListPage);
    fixture.componentRef.setInput('config', CONFIG);
    await settle(fixture);
    http.expectOne((req) => req.url === '/api/v1/people').flush(page(rows));
    await settle(fixture);
    return fixture;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.inject(SessionStore).clear();
  });

  it('exécute une action de ligne sur l’identifiant fourni par la configuration', async () => {
    const fixture = await render(['people:read', 'people:update'], [person('a', { active: false })]);
    const root = fixture.nativeElement as HTMLElement;
    (root.querySelector('[aria-label="Actions pour a"]') as HTMLElement).click();
    fixture.detectChanges();
    (root.querySelector('[aria-label="Activer"]') as HTMLElement).click();

    const request = http.expectOne('/api/v1/people/a/activer');
    expect(request.request.method).toBe('POST');
    request.flush({});
    await settle(fixture);
    // La liste est rechargée après l'action.
    http.expectOne((req) => req.url === '/api/v1/people').flush(page([person('a')]));
  });

  it('ne propose une action que sur les lignes concernées', async () => {
    const fixture = await render(['people:read', 'people:update'], [person('a'), person('b', { active: false })]);
    const root = fixture.nativeElement as HTMLElement;
    (root.querySelector('[aria-label="Actions pour a"]') as HTMLElement).click();
    fixture.detectChanges();
    expect(root.querySelector('[aria-label="Activer"]')).toBeNull();
    (root.querySelector('[aria-label="Actions pour b"]') as HTMLElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('[aria-label="Activer"]').length).toBe(1);
  });

  it('ne propose pas les actions sans la permission', async () => {
    const fixture = await render(['people:read'], [person('a', { active: false })]);
    expect((fixture.nativeElement as HTMLElement).querySelector('[aria-label="Activer"]')).toBeNull();
  });

  it('refuse d’avance de supprimer son propre compte', async () => {
    const fixture = await render(['people:read', 'people:delete'], [person('me'), person('a')]);
    const root = fixture.nativeElement as HTMLElement;
    (root.querySelector('[aria-label="Actions pour me"]') as HTMLElement).click();
    fixture.detectChanges();
    expect(root.querySelector('[aria-label="Supprimer"]')).toBeNull();
    (root.querySelector('[aria-label="Actions pour a"]') as HTMLElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('[aria-label="Supprimer"]').length).toBe(1);
  });

  it('propose seulement « Restaurer » sur une ligne supprimée, et appelle restore', async () => {
    const fixture = await render(
      ['people:read', 'people:update', 'people:delete', 'people:restore'],
      [person('a', { deleted: true })],
    );
    const root = fixture.nativeElement as HTMLElement;
    (root.querySelector('[aria-label="Actions pour a"]') as HTMLElement).click();
    fixture.detectChanges();
    expect(root.querySelector('[aria-label="Modifier"]')).toBeNull();
    expect(root.querySelector('[aria-label="Supprimer"]')).toBeNull();
    (root.querySelector('[aria-label="Restaurer"]') as HTMLElement).click();

    const request = http.expectOne('/api/v1/people/a/restore');
    expect(request.request.method).toBe('POST');
    request.flush({});
    await settle(fixture);
    http.expectOne((req) => req.url === '/api/v1/people').flush(page([person('a')]));
  });

  it('ne propose pas « Restaurer » sans la permission restore', async () => {
    const fixture = await render(['people:read', 'people:update'], [person('a', { deleted: true })]);
    const root = fixture.nativeElement as HTMLElement;
    (root.querySelector('[aria-label="Actions pour a"]') as HTMLElement)?.click();
    fixture.detectChanges();
    expect(root.querySelector('[aria-label="Restaurer"]')).toBeNull();
  });
});
