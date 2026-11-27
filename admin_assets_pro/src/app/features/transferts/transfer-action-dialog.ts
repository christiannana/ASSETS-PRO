import { Component, computed, inject, signal } from '@angular/core';
import { form, validate } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { Transfer } from '../../core/api/models/transfers';
import { errorLines } from '../../core/ui/api-messages';
import { TextField } from '../../core/ui/form-fields';

export type DecisionAction = 'valider' | 'rejeter' | 'annuler';

export interface TransferActionData {
  transfer: Transfer;
  action: DecisionAction;
}

const MAX_TEXT = 2000;

interface Wording {
  title: string;
  lead: string;
  label: string;
  confirm: string;
  danger: boolean;
  required: boolean;
  field: 'commentaire' | 'motif';
}

const WORDING: Record<DecisionAction, Wording> = {
  valider: {
    title: 'Valider ce transfert',
    lead: 'Le transfert passe à « Validé ». Les biens ne bougent qu’à l’exécution.',
    label: 'Commentaire (facultatif)',
    confirm: 'Valider',
    danger: false,
    required: false,
    field: 'commentaire',
  },
  rejeter: {
    title: 'Rejeter ce transfert',
    lead: 'Le transfert est refusé : le demandeur verra votre motif. Les biens sont libérés.',
    label: 'Motif du rejet',
    confirm: 'Rejeter',
    danger: true,
    required: true,
    field: 'motif',
  },
  annuler: {
    title: 'Annuler ce transfert',
    lead: 'L’annulation est définitive : les biens sont libérés et le transfert ne peut plus avancer.',
    label: 'Motif (facultatif)',
    confirm: 'Annuler le transfert',
    danger: true,
    required: false,
    field: 'motif',
  },
};

/** Valider, rejeter ou annuler : un champ de texte, `version`, et le message de l'API en cas de refus. */
@Component({
  selector: 'app-transfer-action-dialog',
  imports: [MatButton, TextField],
  template: `
    <form novalidate (submit)="$event.preventDefault(); submit()">
      <h2 class="title">{{ wording.title }} · {{ data.transfer.reference }}</h2>
      <p class="lead">{{ wording.lead }}</p>
      @if (lines().length > 0) {
        <div class="error" role="alert">
          @for (line of lines(); track $index) {
            <p>{{ line }}</p>
          }
        </div>
      }
      <app-text-field
        [field]="actionForm.text"
        [label]="wording.label"
        [multiline]="true"
        hint="2 000 caractères au plus."
      />
      <div class="actions">
        <button mat-stroked-button type="button" [disabled]="pending()" (click)="ref.close(false)">
          Fermer
        </button>
        <button
          mat-flat-button
          type="submit"
          [class.danger]="wording.danger"
          [disabled]="!actionForm().valid() || pending()"
        >
          {{ pending() ? 'Envoi…' : wording.confirm }}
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
    .danger {
      --mat-button-filled-container-color: #c4314b;
      --mat-button-filled-label-text-color: #ffffff;
    }
  `,
})
export class TransferActionDialog {
  protected readonly data = inject<TransferActionData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<TransferActionDialog, boolean>>(MatDialogRef);
  private readonly api = inject(ApiClient);

  protected readonly wording = WORDING[this.data.action];
  protected readonly model = signal({ text: '' });
  protected readonly actionForm = form(this.model, (path) => {
    validate(path.text, ({ value }) => {
      if (this.wording.required && value().trim() === '') {
        return { kind: 'required', message: 'Le motif est requis.' };
      }
      return value().length > MAX_TEXT
        ? { kind: 'maxLength', message: `${MAX_TEXT} caractères au plus.` }
        : null;
    });
  });
  protected readonly pending = signal(false);
  protected readonly lines = signal<string[]>([]);
  protected readonly canSubmit = computed(() => this.actionForm().valid() && !this.pending());

  protected async submit(): Promise<void> {
    if (!this.canSubmit()) {
      return;
    }
    this.pending.set(true);
    this.lines.set([]);
    const text = this.model().text.trim();
    const body: Record<string, unknown> = { version: this.data.transfer.version };
    if (text !== '') {
      body[this.wording.field] = text;
    }
    try {
      await firstValueFrom(
        this.api.post<Transfer>(`/transferts/${this.data.transfer.id}/${this.data.action}`, body),
      );
      this.ref.close(true);
    } catch (error) {
      const apiError = toApiError(error);
      this.lines.set(
        apiError.code === 'CONFLIT_VERSION'
          ? [
              'Ce transfert a été modifié depuis l’ouverture de la fiche. Fermez ce dialogue : la fiche se recharge.',
            ]
          : errorLines(apiError),
      );
      this.pending.set(false);
    }
  }
}
