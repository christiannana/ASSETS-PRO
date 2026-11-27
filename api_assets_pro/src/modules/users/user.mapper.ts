import { User } from './entities/user.entity';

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

/** Public representation of a user: never carries the password hash nor any token. */
export interface UserResponse {
  id: string;
  matricule: string | null;
  nom: string;
  prenom: string;
  email: string;
  telephone: string | null;
  serviceId: string | null;
  actif: boolean;
  doitChangerMdp: boolean;
  derniereConnexion: Date | null;
  tentativesEchec: number;
  verrouilleJusquA: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  roles: RoleRef[];
  sites?: SiteRef[];
}

export function toUserResponse(
  user: User,
  roles: RoleRef[],
  sites?: SiteRef[],
): UserResponse {
  return {
    id: user.id,
    matricule: user.matricule,
    nom: user.nom,
    prenom: user.prenom,
    email: user.email,
    telephone: user.telephone,
    serviceId: user.serviceId,
    actif: user.actif,
    doitChangerMdp: user.doitChangerMdp,
    derniereConnexion: user.derniereConnexion,
    tentativesEchec: user.tentativesEchec,
    verrouilleJusquA: user.verrouilleJusquA,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    deletedAt: user.deletedAt,
    roles,
    ...(sites !== undefined ? { sites } : {}),
  };
}
