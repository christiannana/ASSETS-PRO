import { InjectionToken, Signal, Type } from '@angular/core';
import { ApiClient } from '../../../core/api/api-client';
import { ApiError } from '../../../core/api/api-error';
import { LookupResource, LookupService } from '../../../core/api/lookups';
import { Option } from '../../../core/ui/form-fields';
import { StatusLabel } from '../../../core/ui/labels';

/** Contenu d'une cellule : texte simple ou tag de couleur. */
export type Cell = { text: string; muted?: boolean } | { tag: StatusLabel };

export interface Column<T> {
  key: string;
  label: string;
  /** Champ de tri accepté par l'API (`?sort=champ:asc`). Absent : colonne non triable. */
  sort?: string;
  align?: 'end';
  /** Largeur de colonne, par exemple `12%`. La somme des colonnes et d’Actions reste 100 %. */
  width?: string;
  cell: (row: T, labelOf: (resource: LookupResource, id: string | null | undefined) => string) => Cell;
}

export type FilterValues = Record<string, string>;

export interface FilterDef {
  /** Nom du paramètre de requête (`siteId`, `actif`, `type`…). */
  key: string;
  label: string;
  /** Options statiques, ou chargées depuis l'API selon les autres filtres. */
  options: Option[] | ((values: FilterValues, lookups: LookupService) => Promise<Option[]>);
  /** Filtres dont le changement remet celui-ci à zéro et recharge ses options. */
  resetOn?: string[];
  /** Libellé du choix « aucun filtre ». Défaut : « Tous ». */
  emptyLabel?: string;
}

export type DrawerMode = 'create' | 'edit' | 'view';

/** Ce que le tiroir expose à son formulaire. Fourni par la liste via `DRAWER_CONTEXT`. */
export interface DrawerContext<T> {
  readonly mode: DrawerMode;
  /** Élément édité ; null en création. */
  readonly item: T | null;
  readonly saving: Signal<boolean>;
  readonly error: Signal<ApiError | null>;
  /** Crée ou modifie via l'API du référentiel, affiche le toast, ferme et recharge. */
  submit(body: object): void;
  /** Exécute une action propre au formulaire (ex. remplacement des centres de coûts). */
  run(action: () => Promise<unknown>, successMessage: string): void;
  cancel(): void;
}

export const DRAWER_CONTEXT = new InjectionToken<DrawerContext<never>>('DRAWER_CONTEXT');

export interface DrawerAction<T> {
  /** Identifiant stable, utilisé pour l'infobulle et le test. */
  id: string;
  icon: string;
  label: string;
  /**
   * `update` : ouvre le tiroir en édition. `read` : édition si l'utilisateur peut aussi modifier,
   * sinon lecture seule.
   */
  permission: 'update' | 'read';
  title: (item: T) => string;
  form: Type<unknown>;
  /** Largeur du tiroir en pixels (440 par défaut). */
  width?: number;
}

/** Qui agit : sert à masquer les actions qu'on ne peut pas exercer sur son propre compte. */
export interface Actor {
  userId: string | null;
}

/** Action de ligne exécutée directement sur l'API (activer, déverrouiller…), sans tiroir. */
export interface RowCommand<T> {
  id: string;
  icon: string;
  label: string;
  /** Action de permission sur la ressource : `update` donne `users:update`. */
  permission: string;
  visible?: (row: T, actor: Actor) => boolean;
  /** Absent : l'action part au clic. Présent : une confirmation s'ouvre d'abord. */
  confirm?: (row: T) => { title: string; message: string; confirmLabel: string; danger?: boolean };
  run: (api: ApiClient, row: T) => Promise<unknown>;
  success: (row: T) => string;
}

export interface CardField {
  label: string;
  value: string;
}

export interface CardStat {
  value: number;
  label: string;
}

/** Présentation d'une ligne sous forme de carte, à la place du tableau. */
export interface CardView {
  title: string;
  subtitle: string;
  initials: string;
  status: StatusLabel;
  chips: string[];
  fields: CardField[];
  stat?: CardStat;
}

export interface ReferentialConfig<T extends object> {
  /** Identifiant d'une ligne dans l'URL de l'API. Défaut : `row.id`. */
  idOf?: (row: T) => string;
  /** `false` : pas de bouton « Nouveau » (liste fixée par l'API, ex. paramètres). Défaut : `true`. */
  creatable?: boolean;
  /** `false` : pas de suppression. Défaut : `true`. */
  removable?: boolean;
  /** Verbe de la modification. Défaut : `patch`. */
  updateMethod?: 'patch' | 'put';
  /** Ligne supprimée (affichée seulement avec un filtre « inclure les supprimés »). */
  softDeleted?: (row: T) => boolean;
  /** Propose « Restaurer » sur les lignes supprimées : `POST <path>/:id/restore`. */
  restorable?: boolean;
  /** Suppression refusée d'avance pour certaines lignes (rôle système, son propre compte). */
  deletable?: (row: T, actor: Actor) => boolean;
  commands?: RowCommand<T>[];
  /** Largeur du tiroir en pixels (440 par défaut). */
  drawerWidth?: number;
  /** Chemin de l'API sans préfixe, ex. `/sites`. */
  path: string;
  /** Préfixe des permissions : `sites` donne `sites:read`, `sites:create`… */
  resource: string;
  title: string;
  subtitle: string;
  /** Nom au singulier, pour les titres et les toasts : « Site ». */
  singular: string;
  feminine: boolean;
  /** Nom de l'élément pour les confirmations : « le site SIEGE ». */
  describe: (item: T) => string;
  columns: Column<T>[];
  /**
   * Présente chaque ligne en carte. Le tableau n'est alors pas affiché.
   * `labelOf` résout le libellé d'un référentiel parent (service, site…).
   */
  toCard?: (
    row: T,
    labelOf: (resource: LookupResource, id: string | null | undefined) => string,
  ) => CardView;
  filters: FilterDef[];
  /** Formulaire de création / modification, affiché dans le tiroir. */
  form: Type<unknown>;
  /** Valeur par défaut de la création côté filtre site (`siteId`), si le référentiel le porte. */
  siteFilter?: boolean;
  /** Titre du tiroir selon le mode. */
  drawerTitle?: (mode: DrawerMode, item: T | null) => string;
  /** Actions de ligne supplémentaires qui ouvrent un autre tiroir. */
  actions?: DrawerAction<T>[];
  /** Lecture seule autorisée : une action « Voir » ouvre le tiroir en mode `view`. */
  viewable?: boolean;
  /** Libellés d'identifiants parents à précharger pour les cellules de la page. */
  parents?: { resource: LookupResource; id: (row: T) => string | null }[];
}
