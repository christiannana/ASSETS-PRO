import { Component, computed, inject, signal } from '@angular/core';
import { form, validate } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { Asset } from '../../core/api/models/assets';
import { errorLines } from '../../core/ui/api-messages';
import { toIsoDate } from '../../core/ui/date-format';
import { DateField, SelectField, TextField } from '../../core/ui/form-fields';
import { ASSET_STATUS, EXIT_STATUS } from '../../core/ui/labels';
import { numberOrNull, optionalNumber, requiredText } from '../referentials/shared/form-utils';

export interface AssetExitData {
  asset: Asset;
}

const MAX_REASON = 500;

/** Dialogue de sortie : `POST /biens/:id/sortie` avec le motif, la date et `version`. */
@Component({
  selector: 'app-asset-exit-dialog',
  imports: [MatButton, SelectField, DateField, TextField],
  template: `
    <form novalidate (submit)="$event.preventDefault(); submit()">
      <h2 class="title">Sortie de {{ data.asset.codeBien }}</h2>
      <p class="lead">
        Le bien quitte le patrimoine actif. Vous pourrez annuler la sortie si votre profil le permet.
      </p>
      @if (lines().length > 0) {
        <div class="error" role="alert">
          @for (line of lines(); track $index) {
            <p>{{ line }}</p>
          }
        </div>
      }
      <div class="fields">
        <app-select-field [field]="exitForm.statut" label="Motif de sortie" [options]="reasons" />
        <app-date-field [field]="exitForm.dateSortie" label="Date de sortie" />
        <app-text-field
          [field]="exitForm.motifSortie"
          label="Précisions"
          [multiline]="true"
          hint="500 caractères au plus."
        />
        @if (isSale()) {
          <app-text-field
            [field]="exitForm.valeurCession"
            label="Valeur de cession ({{ data.asset.devise }})"
            inputmode="decimal"
            hint="Facultatif."
          />
        }
      </div>
      <div class="actions">
        <button mat-stroked-button type="button" [disabled]="pending()" (click)="ref.close(false)">Annuler</button>
        <button mat-flat-button type="submit" [disabled]="!exitForm().valid() || pending()">
          {{ pending() ? 'Enregistrement…' : 'Enregistrer la sortie' }}
        </button>
      </div>
    </form>
  `,
  styles: `
    :host {
      display: block;
      padding: 20px 24px 16px;
    }
    .title {
      margin: 0 0 6px;
      font-size: 16px;
      font-weight: 600;
    }
    .lead {
      margin: 0 0 14px;
      color: #5c6b7a;
      font-size: 13px;
    }
    .fields {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .error {
      margin-bottom: 12px;
      padding: 8px 12px;
      border-radius: 6px;
      background: #fbe6ea;
      color: #a52640;
      font-size: 13px;
    }
    .error p {
      margin: 0;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
  `,
})
export class AssetExitDialog {
  protected readonly data = inject<AssetExitData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<AssetExitDialog, boolean>>(MatDialogRef);
  private readonly api = inject(ApiClient);

  protected readonly reasons = EXIT_STATUS.map((value) => ({ value, label: ASSET_STATUS[value].label }));
  protected readonly model = signal<{
    statut: string;
    dateSortie: Date | null;
    motifSortie: string;
    valeurCession: string;
  }>({ statut: 'CEDE', dateSortie: new Date(), motifSortie: '', valeurCession: '' });

  protected readonly exitForm = form(this.model, (path) => {
    requiredText(path.motifSortie, 'Le motif est requis.');
    validate(path.motifSortie, ({ value }) =>
      value().length > MAX_REASON ? { kind: 'maxLength', message: `${MAX_REASON} caractères au plus.` } : null,
    );
    validate(path.dateSortie, ({ value }) =>
      value() === null ? { kind: 'required', message: 'La date de sortie est requise.' } : null,
    );
    optionalNumber(path.valeurCession, { label: 'La valeur de cession', min: 0 });
  });

  protected readonly isSale = computed(() => this.model().statut === 'CEDE');
  protected readonly pending = signal(false);
  protected readonly lines = signal<string[]>([]);

  protected async submit(): Promise<void> {
    if (!this.exitForm().valid() || this.pending()) {
      return;
    }
    this.pending.set(true);
    this.lines.set([]);
    const value = this.model();
    const body: Record<string, unknown> = {
      statut: value.statut,
      dateSortie: toIsoDate(value.dateSortie),
      motifSortie: value.motifSortie.trim(),
      version: this.data.asset.version,
    };
    const cession = value.statut === 'CEDE' ? numberOrNull(value.valeurCession) : null;
    if (cession !== null) {
      body['valeurCession'] = cession;
    }
    try {
      await firstValueFrom(this.api.post<Asset>(`/biens/${this.data.asset.id}/sortie`, body));
      this.ref.close(true);
    } catch (error) {
      const apiError = toApiError(error);
      this.lines.set(
        apiError.code === 'CONFLIT_VERSION'
          ? ['Ce bien a été modifié depuis l’ouverture de la fiche. Fermez ce dialogue : la fiche se recharge.']
          : errorLines(apiError),
      );
      this.pending.set(false);
    }
  }
}
