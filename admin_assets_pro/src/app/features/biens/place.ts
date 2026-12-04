import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';

/** Position d'un bien reconstituée niveau par niveau, identifiants et libellés. */
export interface ResolvedPlace {
  siteId: string;
  zoneId: string;
  emplacementId: string;
  /** « Siège › Zone 1 › Bureau 12 ». */
  label: string;
}

interface Named {
  nom: string;
}

/**
 * `GET /biens/:id` ne donne que `emplacementId`. Le site et la zone se retrouvent en remontant :
 * emplacement, zone, site.
 */
export async function resolvePlace(api: ApiClient, emplacementId: string): Promise<ResolvedPlace | null> {
  try {
    const emplacement = await firstValueFrom(
      api.get<Named & { zoneId: string }>(`/emplacements/${emplacementId}`),
    );
    const zone = await firstValueFrom(api.get<Named & { siteId: string }>(`/zones/${emplacement.zoneId}`));
    const site = await firstValueFrom(api.get<Named>(`/sites/${zone.siteId}`));
    return {
      siteId: zone.siteId,
      zoneId: emplacement.zoneId,
      emplacementId,
      label: [site.nom, zone.nom, emplacement.nom].join(' › '),
    };
  } catch {
    return null;
  }
}
