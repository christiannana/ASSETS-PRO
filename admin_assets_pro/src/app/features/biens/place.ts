import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';

/** Position d'un bien reconstituée niveau par niveau, identifiants et libellés. */
export interface ResolvedPlace {
  siteId: string;
  localisationId: string;
  zoneId: string;
  emplacementId: string;
  /** « Siège › Bâtiment A › Zone 1 › Bureau 12 ». */
  label: string;
}

interface Named {
  nom: string;
}

/**
 * `GET /biens/:id` ne donne que `emplacementId`. Le site, la localisation et la zone se
 * retrouvent en remontant : emplacement, zone, localisation, site (4 requêtes, une fois).
 * Renvoie null si l'un des niveaux est illisible (droit de lecture manquant, supprimé).
 */
export async function resolvePlace(api: ApiClient, emplacementId: string): Promise<ResolvedPlace | null> {
  try {
    const emplacement = await firstValueFrom(
      api.get<Named & { zoneId: string }>(`/emplacements/${emplacementId}`),
    );
    const zone = await firstValueFrom(
      api.get<Named & { localisationId: string }>(`/zones/${emplacement.zoneId}`),
    );
    const localisation = await firstValueFrom(
      api.get<Named & { siteId: string }>(`/localisations/${zone.localisationId}`),
    );
    const site = await firstValueFrom(api.get<Named>(`/sites/${localisation.siteId}`));
    return {
      siteId: localisation.siteId,
      localisationId: zone.localisationId,
      zoneId: emplacement.zoneId,
      emplacementId,
      label: [site.nom, localisation.nom, zone.nom, emplacement.nom].join(' › '),
    };
  } catch {
    return null;
  }
}
