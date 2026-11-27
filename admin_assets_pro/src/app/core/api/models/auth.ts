export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  refreshExpiresIn: number;
  doitChangerMdp: boolean;
}

export interface Me {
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
  roles: { id: string; code: string; libelle: string }[];
  permissions: string[];
  sitesAccessibles: {
    tous: boolean;
    sites: { id: string; code: string; nom: string }[];
  };
}
