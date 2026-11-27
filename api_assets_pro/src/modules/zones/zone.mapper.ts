import { Zone } from './entities/zone.entity';

export interface ZoneResponse {
  id: string;
  code: string;
  nom: string;
  localisationId: string;
  createdAt: Date;
  updatedAt: Date;
}

export function toZoneResponse(zone: Zone): ZoneResponse {
  return {
    id: zone.id,
    code: zone.code,
    nom: zone.nom,
    localisationId: zone.localisationId,
    createdAt: zone.createdAt,
    updatedAt: zone.updatedAt,
  };
}
