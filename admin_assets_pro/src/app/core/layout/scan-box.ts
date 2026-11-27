import { Component, inject, signal } from '@angular/core';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../api/api-client';
import { toApiError } from '../api/api-error';
import { AssetScan } from '../api/models/assets';
import { Icon } from '../ui/icon';
import { Notifier } from '../ui/notifier';

/**
 * Champ de scan de la barre du haut : un lecteur code-barres « clavier » tape la valeur puis
 * Entrée. L'API retrouve le bien par code-barres, ou par code du bien, et on ouvre sa fiche.
 */
@Component({
  selector: 'app-scan-box',
  imports: [MatFormField, MatInput, MatPrefix, Icon],
  template: `
    <mat-form-field class="scan" appearance="outline" subscriptSizing="dynamic">
      <app-icon matPrefix name="qr_code_scanner" />
      <input
        matInput
        type="text"
        autocomplete="off"
        placeholder="Scanner ou saisir un code"
        aria-label="Scanner ou saisir un code-barres ou un code de bien"
        [value]="value()"
        (input)="onInput($event)"
        (keydown.enter)="open()"
      />
    </mat-form-field>
  `,
  styles: `
    :host {
      display: block;
    }
    .scan {
      width: 280px;
      --mat-form-field-container-height: 36px;
      --mat-form-field-container-vertical-padding: 6px;
    }
    @media (max-width: 960px) {
      .scan {
        width: 180px;
      }
    }
  `,
})
export class ScanBox {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly notifier = inject(Notifier);

  protected readonly value = signal('');
  protected readonly busy = signal(false);

  protected onInput(event: Event): void {
    this.value.set((event.target as HTMLInputElement).value);
  }

  protected async open(): Promise<void> {
    const code = this.value().trim();
    if (code === '' || this.busy()) {
      return;
    }
    this.busy.set(true);
    try {
      // L'API décode la valeur une seconde fois : on l'encode deux fois pour que `%` et `/` passent.
      const scan = await firstValueFrom(
        this.api.get<AssetScan>(`/biens/scan/${encodeURIComponent(encodeURIComponent(code))}`),
      );
      this.value.set('');
      await this.router.navigate(['/biens', scan.id]);
    } catch (error) {
      const apiError = toApiError(error);
      this.notifier.error(apiError.status === 404 ? 'Aucun bien pour ce code.' : apiError.message);
    } finally {
      this.busy.set(false);
    }
  }
}
