import { Component, inject, input, signal } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatTooltip } from '@angular/material/tooltip';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { AssetPlace } from '../../core/api/models/assets';
import { CampaignLine } from '../../core/api/models/inventories';
import { PersonRef } from '../../core/api/models/transfers';
import { saveBlob } from '../../core/ui/download';
import { Icon } from '../../core/ui/icon';
import { Notifier } from '../../core/ui/notifier';

/** « Siège › Bureau 12 » : le site et l'emplacement suffisent dans un tableau ; le détail est dans le titre. */
export function shortPlace(place: AssetPlace | null): string {
  return place ? `${place.site.nom} › ${place.emplacement.nom}` : '';
}

export function fullPlace(place: AssetPlace | null): string {
  return place
    ? [place.site, place.localisation, place.zone, place.emplacement]
        .map((level) => level.nom)
        .join(' › ')
    : '';
}

/** Code du bien attendu, ou code scanné quand aucun bien ne correspond (surplus). */
export function lineCode(line: CampaignLine): string {
  return line.bien?.codeBien ?? line.codeScanne ?? '';
}

export function personName(person: PersonRef | null): string {
  return person ? `${person.prenom} ${person.nom}`.trim() : '';
}

/** Télécharge la photo d'un scan (`GET /documents/:id/download`, droit `documents:read`). */
@Component({
  selector: 'app-line-photo',
  imports: [MatIconButton, MatTooltip, Icon],
  template: `
    <button
      mat-icon-button
      type="button"
      matTooltip="Télécharger la photo du scan"
      aria-label="Télécharger la photo du scan"
      [disabled]="busy()"
      (click)="download()"
    >
      <app-icon name="download" />
    </button>
  `,
})
export class LinePhoto {
  readonly documentId = input.required<string>();

  private readonly api = inject(ApiClient);
  private readonly notifier = inject(Notifier);
  protected readonly busy = signal(false);

  protected async download(): Promise<void> {
    this.busy.set(true);
    try {
      const file = await firstValueFrom(
        this.api.getBlob(`/documents/${this.documentId()}/download`),
      );
      saveBlob(file, `photo-inventaire.${file.type === 'image/png' ? 'png' : 'jpg'}`);
    } catch (error) {
      this.notifier.error(toApiError(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
