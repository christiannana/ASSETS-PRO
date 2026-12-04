import { Zone } from './entities/zone.entity';

export interface ZoneResponse {
  id: string;
  code: string;
  nom: string;
  siteId: string;
  createdAt: Date;
  updatedAt: Date;
}

export function toZoneResponse(zone: Zone): ZoneResponse {
  return {
    id: zone.id,
    code: zone.code,
    nom: zone.nom,
    siteId: zone.siteId,
    createdAt: zone.createdAt,
    updatedAt: zone.updatedAt,
  };
}
