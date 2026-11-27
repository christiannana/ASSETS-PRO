import { Component, Injectable, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { toApiError } from '../api/api-error';
import { errorLines } from './api-messages';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
  /** Action exécutée au clic. Si elle échoue, le dialogue reste ouvert et affiche l'erreur de l'API. */
  action: () => Promise<unknown>;
  danger?: boolean;
}

@Component({
  selector: 'app-confirm-dialog',
  imports: [MatButton],
  template: `
    <h2 class="title">{{ data.title }}</h2>
    <p class="message">{{ data.message }}</p>
    @if (lines().length > 0) {
      <div class="error" role="alert">
        @for (line of lines(); track $index) {
          <p>{{ line }}</p>
        }
      </div>
    }
    <div class="actions">
      <button mat-stroked-button type="button" [disabled]="pending()" (click)="ref.close(false)">Annuler</button>
      <button
        mat-flat-button
        type="button"
        [class.danger]="data.danger"
        [disabled]="pending()"
        (click)="confirm()"
      >
        {{ data.confirmLabel }}
      </button>
    </div>
  `,
  styles: `
    :host {
      display: block;
      padding: 20px 24px 16px;
    }
    .title {
      margin: 0 0 8px;
      font-size: 16px;
      font-weight: 600;
    }
    .message {
      margin: 0 0 12px;
      color: #1b2430;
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
    .error p + p {
      margin-top: 4px;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .danger {
      --mat-button-filled-container-color: #c4314b;
      --mat-button-filled-label-text-color: #ffffff;
    }
  `,
})
export class ConfirmDialog {
  protected readonly data = inject<ConfirmOptions>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<ConfirmDialog, boolean>>(MatDialogRef);
  protected readonly pending = signal(false);
  protected readonly lines = signal<string[]>([]);

  protected async confirm(): Promise<void> {
    this.pending.set(true);
    this.lines.set([]);
    try {
      await this.data.action();
      this.ref.close(true);
    } catch (error) {
      this.lines.set(errorLines(toApiError(error)));
      this.pending.set(false);
    }
  }
}

@Injectable({ providedIn: 'root' })
export class Confirmer {
  private readonly dialog = inject(MatDialog);

  /** Vrai si l'utilisateur a confirmé et que l'action a réussi. */
  async ask(options: ConfirmOptions): Promise<boolean> {
    const ref = this.dialog.open<ConfirmDialog, ConfirmOptions, boolean>(ConfirmDialog, {
      data: options,
      width: '420px',
      maxWidth: '92vw',
      autoFocus: 'dialog',
    });
    return (await new Promise<boolean | undefined>((resolve) => {
      ref.afterClosed().subscribe(resolve);
    })) === true;
  }
}
