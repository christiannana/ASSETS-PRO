import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../api/api-client';
import { toApiError } from '../api/api-error';
import { AssetScan } from '../api/models/assets';
import { Icon } from '../ui/icon';
import { Notifier } from '../ui/notifier';

/**
 * Champ de scan : un lecteur code-barres « clavier » tape la valeur puis Entrée.
 * L'API retrouve le bien par code-barres ou par code du bien, puis ouvre sa fiche.
 */
@Component({
  selector: 'app-scan-box',
  imports: [Icon],
  template: `
    <label class="scan">
      <span class="scan-label">Scanner</span>
      <span class="scan-field">
        <app-icon name="qr_code_scanner" />
        <input
          type="text"
          autocomplete="off"
          placeholder="Code-barres ou code bien"
          aria-label="Scanner ou saisir un code-barres ou un code de bien"
          [value]="value()"
          [disabled]="busy()"
          (input)="onInput($event)"
          (keydown.enter)="open()"
        />
      </span>
    </label>
  `,
  styles: `
    :host {
      display: block;
    }
    .scan {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 0;
      color: #9fb0c3;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .scan-field {
      display: flex;
      align-items: center;
      gap: 8px;
      height: 32px;
      padding: 0 10px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.06);
      color: #e8f3fc;
    }
    .scan-field:focus-within {
      border-color: rgba(15, 108, 189, 0.85);
      outline: 2px solid rgba(15, 108, 189, 0.35);
      outline-offset: 0;
    }
    .scan-field app-icon {
      flex: none;
      opacity: 0.9;
    }
    input {
      width: 100%;
      min-width: 0;
      border: 0;
      background: transparent;
      color: #fff;
      font: inherit;
      font-size: 13px;
      font-weight: 500;
      line-height: 1.2;
    }
    input::placeholder {
      color: #8fa3b8;
    }
    input:focus {
      outline: none;
    }
    input:disabled {
      opacity: 0.6;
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