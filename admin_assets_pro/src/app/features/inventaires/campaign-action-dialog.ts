import { Component, computed, inject, signal } from '@angular/core';
import { form, validate } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { Campaign } from '../../core/api/models/inventories';
import { errorLines } from '../../core/ui/api-messages';
import { TextField, ToggleField } from '../../core/ui/form-fields';

export type CampaignDialogAction = 'cloturer' | 'annuler';

export interface CampaignActionData {
  campaign: Campaign;
  action: CampaignDialogAction;
  /** Droit « campagnes-inventaire:forcer-cloture » : sans lui, la case « Forcer » n'existe pas. */
  canForce: boolean;
}

const MAX_MOTIF = 2000;

/** Clôturer (avec la case « Forcer » si le droit existe) ou annuler (avec un motif facultatif). */
@Component({
  selector: 'app-campaign-action-dialog',
  imports: [MatButton, TextField, ToggleField],
  template: `
    <form novalidate (submit)="$event.preventDefault(); submit()">
      @if (closing) {
        <h2 class="title">Clôturer · {{ data.campaign.code }}</h2>
        @if (remaining() === 0) {
          <p class="lead">
            Toutes les lignes ont été traitées. La clôture est définitive ; les écarts restent à
            valider puis à appliquer.
          </p>
        } @else {
          <p class="lead">
            Il reste <strong>{{ remaining() }}</strong> ligne{{ remaining() > 1 ? 's' : '' }} à
            vérifier. La clôture est définitive.
          </p>
          @if (data.canForce) {
            <div class="force">
              <app-toggle-field [field]="closeForm.forcer" label="Forcer la clôture" />
              <p class="hint">
                Les lignes non scannées passeront en « non trouvé » : elles deviendront des écarts à
                valider.
              </p>
            </div>
          } @else {
            <p class="warning">
              Vous n’avez pas le droit de forcer la clôture : scannez d’abord les lignes restantes.
            </p>
          }
        }
      } @else {
        <h2 class="title">Annuler · {{ data.campaign.code }}</h2>
        <p class="lead">
          L’annulation est définitive : la campagne ne peut plus être démarrée ni scannée. Le motif
          est ajouté à sa description.
        </p>
        <app-text-field
          [field]="cancelForm.motif"
          label="Motif (facultatif)"
          [multiline]="true"
          hint="2 000 caractères au plus."
        />
      }
      @if (lines().length > 0) {
        <div class="error" role="alert">
          @for (line of lines(); track $index) {
            <p>{{ line }}</p>
          }
        </div>
      }
      <div class="actions">
        <button mat-stroked-button type="button" [disabled]="pending()" (click)="ref.close(false)">
          Fermer
        </button>
        <button mat-flat-button type="submit" [class.danger]="!closing" [disabled]="!canSubmit()">
          {{ pending() ? 'Envoi…' : closing ? 'Clôturer' : 'Annuler la campagne' }}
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
      color: #1b2430;
      font-size: 14px;
    }
    .force {
      padding: 10px 12px;
      border: 1px solid #f1dca3;
      border-radius: 6px;
      background: #fdf3d6;
    }
    .hint {
      margin: 6px 0 0;
      color: #7a5a00;
      font-size: 13px;
    }
    .warning {
      margin: 0;
      padding: 8px 12px;
      border-radius: 6px;
      background: #fdf3d6;
      color: #7a5a00;
      font-size: 13px;
    }
    .error {
      margin-top: 12px;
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
    .danger {
      --mat-button-filled-container-color: #c4314b;
      --mat-button-filled-label-text-color: #ffffff;
    }
  `,
})
export class CampaignActionDialog {
  protected readonly data = inject<CampaignActionData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<CampaignActionDialog, boolean>>(MatDialogRef);
  private readonly api = inject(ApiClient);

  protected readonly closing = this.data.action === 'cloturer';
  protected readonly remaining = computed(() => this.data.campaign.avancement.parStatut.A_VERIFIER);

  protected readonly closeModel = signal({ forcer: false });
  protected readonly closeForm = form(this.closeModel);
  protected readonly cancelModel = signal({ motif: '' });
  protected readonly cancelForm = form(this.cancelModel, (path) => {
    validate(path.motif, ({ value }) =>
      value().length > MAX_MOTIF
        ? { kind: 'maxLength', message: `${MAX_MOTIF} caractères au plus.` }
        : null,
    );
  });

  protected readonly pending = signal(false);
  protected readonly lines = signal<string[]>([]);

  /** Sans le droit de forcer, une clôture avec des lignes restantes serait refusée : on ne l'offre pas. */
  protected readonly canSubmit = computed(() => {
    if (this.pending()) {
      return false;
    }
    if (!this.closing) {
      return this.cancelForm().valid();
    }
    if (this.remaining() === 0) {
      return true;
    }
    return this.data.canForce && this.closeModel().forcer;
  });

  protected async submit(): Promise<void> {
    if (!this.canSubmit()) {
      return;
    }
    this.pending.set(true);
    this.lines.set([]);
    const { campaign } = this.data;
    const body: Record<string, unknown> = { version: campaign.version };
    if (this.closing) {
      if (this.remaining() > 0) {
        body['forcer'] = true;
      }
    } else {
      const motif = this.cancelModel().motif.trim();
      if (motif !== '') {
        body['motif'] = motif;
      }
    }
    try {
      await firstValueFrom(
        this.api.post<Campaign>(`/campagnes-inventaire/${campaign.id}/${this.data.action}`, body),
      );
      this.ref.close(true);
    } catch (error) {
      const apiError = toApiError(error);
      this.lines.set(
        apiError.code === 'CONFLIT_VERSION'
          ? [
              'Cette campagne a été modifiée depuis l’ouverture de la fiche. Fermez ce dialogue : la fiche se recharge.',
            ]
          : errorLines(apiError),
      );
      this.pending.set(false);
    }
  }
}
