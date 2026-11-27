import { Location } from './entities/location.entity';
import { LocationType } from './enums/location-type.enum';

export interface LocationResponse {
  id: string;
  code: string;
  nom: string;
  type: LocationType;
  siteId: string;
  createdAt: Date;
  updatedAt: Date;
}

export function toLocationResponse(location: Location): LocationResponse {
  return {
    id: location.id,
    code: location.code,
    nom: location.nom,
    type: location.type,
    siteId: location.siteId,
    createdAt: location.createdAt,
    updatedAt: location.updatedAt,
  };
}
