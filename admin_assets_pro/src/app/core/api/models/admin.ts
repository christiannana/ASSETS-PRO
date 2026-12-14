export interface RoleRef {
  id: string;
  code: string;
  libelle: string;
}

export interface SiteRef {
  id: string;
  code: string;
  nom: string;
}

export interface User {
  id: string;
  matricule: string | null;
  nom: string;
  prenom: string;
  email: string;
  telephone: string | null;
  serviceId: string | null;
  actif: boolean;
  doitChangerMdp: boolean;
  derniereConnexion: string | null;
  tentativesEchec: number;
  verrouilleJusquA: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  roles: RoleRef[];
  /** `null` si l'utilisateur n'est pas agent d'inventaire. */
  biensInventories?: number | null;
  /** Présent seulement dans le détail (`GET /users/:id`), pas dans la liste. */
  sites?: SiteRef[];
}

export interface Permission {
  id: string;
  /** `ressource:action`, ex. `sites:read`. */
  code: string;
  /** « Ressource : action », ex. « Sites : lecture ». */
  libelle: string;
  module: string;
}

export interface Role {
  id: string;
  code: string;
  libelle: string;
  description: string | null;
  systeme: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  /** Présent dans le détail (`GET /roles/:id`), pas dans la liste. */
  permissions?: Permission[];
}

export type SettingType = 'STRING' | 'NUMBER' | 'BOOLEAN' | 'JSON';

export interface Setting {
  cle: string;
  valeur: unknown;
  type: SettingType;
  description: string | null;
  modifiable: boolean;
  updatedAt: string;
}
