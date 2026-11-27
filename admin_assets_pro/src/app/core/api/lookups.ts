import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from './api-client';
import { Page } from './models/page';

export type LookupResource =
  | 'sites'
  | 'localisations'
  | 'zones'
  | 'services'
  | 'centres-couts'
  | 'familles'
  | 'categories'
  | 'roles'
  | 'fournisseurs'
  | 'emplacements'
  | 'users';

interface LookupDefinition {
  path: string;
  label: (item: Record<string, unknown>) => string;
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

const codeAnd = (field: string) => (item: Record<string, unknown>): string => {
  const code = text(item['code']);
  const name = text(item[field]);
  return code && name ? `${code} — ${name}` : code || name;
};

const DEFINITIONS: Record<LookupResource, LookupDefinition> = {
  sites: { path: '/sites', label: codeAnd('nom') },
  localisations: { path: '/localisations', label: codeAnd('nom') },
  zones: { path: '/zones', label: codeAnd('nom') },
  services: { path: '/services', label: codeAnd('nom') },
  'centres-couts': { path: '/centres-couts', label: codeAnd('libelle') },
  familles: { path: '/familles-biens', label: codeAnd('libelle') },
  categories: { path: '/categories-biens', label: codeAnd('libelle') },
  roles: { path: '/roles', label: codeAnd('libelle') },
  fournisseurs: { path: '/fournisseurs', label: codeAnd('raisonSociale') },
  emplacements: { path: '/emplacements', label: codeAnd('nom') },
  users: {
    path: '/users',
    label: (item) => `${text(item['prenom'])} ${text(item['nom'])}`.trim(),
  },
};

export interface LookupOption {
  value: string;
  label: string;
}

/**
 * Listes de choix et libellés des éléments parents. Une liste de choix charge au plus 100
 * éléments (limite de l'API). Un libellé manquant est demandé à l'API une seule fois.
 */
@Injectable({ providedIn: 'root' })
export class LookupService {
  private readonly api = inject(ApiClient);
  private readonly labels = signal<Record<string, string>>({});
  private readonly preloaded = new Set<LookupResource>();
  private readonly requested = new Set<string>();

  /** Libellé connu, ou chaîne vide tant qu'il n'est pas chargé. Lisible depuis un template. */
  labelOf(resource: LookupResource, id: string | null | undefined): string {
    if (!id) {
      return '';
    }
    return this.labels()[`${resource}:${id}`] ?? '';
  }

  /** Liste de choix : au plus 100 éléments, triés par code. Une erreur donne une liste vide. */
  async options(
    resource: LookupResource,
    filter: Record<string, string | undefined> = {},
  ): Promise<LookupOption[]> {
    const definition = DEFINITIONS[resource];
    try {
      const page = await firstValueFrom(
        this.api.get<Page<Record<string, unknown>>>(definition.path, { ...filter, limit: 100 }),
      );
      const known: Record<string, string> = {};
      const options = page.data.map((item) => {
        const value = text(item['id']);
        const label = definition.label(item);
        known[`${resource}:${value}`] = label;
        return { value, label };
      });
      this.remember(known);
      return options;
    } catch {
      return [];
    }
  }

  /**
   * Charge les libellés des identifiants affichés. Une première liste de 100 éléments couvre
   * le cas courant ; les identifiants restants sont demandés un par un, une seule fois.
   */
  async ensure(resource: LookupResource, ids: readonly (string | null | undefined)[]): Promise<void> {
    const wanted = [...new Set(ids.filter((id): id is string => !!id))];
    if (wanted.length === 0) {
      return;
    }
    if (!this.preloaded.has(resource)) {
      this.preloaded.add(resource);
      await this.options(resource);
    }
    const definition = DEFINITIONS[resource];
    const missing = wanted.filter(
      (id) => !this.labels()[`${resource}:${id}`] && !this.requested.has(`${resource}:${id}`),
    );
    if (missing.length === 0) {
      return;
    }
    const known: Record<string, string> = {};
    await Promise.all(
      missing.map(async (id) => {
        this.requested.add(`${resource}:${id}`);
        try {
          const item = await firstValueFrom(this.api.get<Record<string, unknown>>(`${definition.path}/${id}`));
          known[`${resource}:${id}`] = definition.label(item);
        } catch {
          // Libellé introuvable (supprimé ou hors périmètre) : la cellule reste vide.
        }
      }),
    );
    this.remember(known);
  }

  private remember(known: Record<string, string>): void {
    if (Object.keys(known).length > 0) {
      this.labels.update((current) => ({ ...current, ...known }));
    }
  }
}
