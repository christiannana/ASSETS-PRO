import { Site } from './entities/site.entity';

export interface SiteResponse {
  id: string;
  code: string;
  nom: string;
  adresse: string | null;
  ville: string | null;
  pays: string | null;
  latitude: number | null;
  longitude: number | null;
  actif: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function toCoordinate(value: number | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return value.toFixed(6);
}

export function fromCoordinate(value: string | null): number | null {
  return value === null ? null : Number(value);
}

export function toSiteResponse(site: Site): SiteResponse {
  return {
    id: site.id,
    code: site.code,
    nom: site.nom,
    adresse: site.adresse,
    ville: site.ville,
    pays: site.pays,
    latitude: fromCoordinate(site.latitude),
    longitude: fromCoordinate(site.longitude),
    actif: site.actif,
    createdAt: site.createdAt,
    updatedAt: site.updatedAt,
  };
}

export interface TreePlace {
  id: string;
  code: string;
  nom: string;
  type: string;
  nombreEnfants: number;
}

export interface TreeZone {
  id: string;
  code: string;
  nom: string;
  type: null;
  nombreEnfants: number;
  emplacements: TreePlace[];
}

export interface TreeLocation {
  id: string;
  code: string;
  nom: string;
  type: string;
  nombreEnfants: number;
  zones: TreeZone[];
}

export interface SiteTree {
  id: string;
  code: string;
  nom: string;
  type: null;
  nombreEnfants: number;
  localisations: TreeLocation[];
}
