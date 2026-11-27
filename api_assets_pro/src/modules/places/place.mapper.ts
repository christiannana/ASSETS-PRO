import { Place } from './entities/place.entity';
import { PlaceType } from './enums/place-type.enum';

export interface PlaceResponse {
  id: string;
  code: string;
  nom: string;
  type: PlaceType;
  zoneId: string;
  capacite: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export function toPlaceResponse(place: Place): PlaceResponse {
  return {
    id: place.id,
    code: place.code,
    nom: place.nom,
    type: place.type,
    zoneId: place.zoneId,
    capacite: place.capacite,
    createdAt: place.createdAt,
    updatedAt: place.updatedAt,
  };
}
