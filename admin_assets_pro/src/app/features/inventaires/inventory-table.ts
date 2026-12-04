import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { LookupService } from '../../core/api/lookups';
import { InventoryEntry, inventoryAuthor } from '../../core/api/models/inventories';
import { SessionStore } from '../../core/auth/session-store';
import { formatDateTime } from '../../core/ui/date-format';
import { saveBlob } from '../../core/ui/download';
import { ASSET_CONDITION, statusLabel } from '../../core/ui/labels';
import { Notifier } from '../../core/ui/notifier';
import { StatusTag } from '../../core/ui/status-tag';

/** Tableau de constats, partagé par le journal et l'onglet de la fiche d'un bien. */
@Component({
  selector: 'app-inventory-table',
  imports: [RouterLink, MatButton, StatusTag],
  templateUrl: './inventory-table.html',
  styleUrl: './inventory-table.css',
})
export class InventoryTable {
  readonly rows = input.required<InventoryEntry[]>();
  /** La fiche d'un bien n'a pas besoin de répéter le bien sur chaque ligne. */
  readonly showAsset = input(true);

  private readonly api = inject(ApiClient);
  private readonly lookups = inject(LookupService);
  private readonly notifier = inject(Notifier);
  private readonly session = inject(SessionStore);

  protected readonly busyId = signal<string | null>(null);
  protected readonly canOpenAsset = computed(() => this.session.has('biens:read'));
  protected readonly canDownload = computed(() => this.session.has('documents:read'));

  protected readonly condition = (value: string) => statusLabel(ASSET_CONDITION, value);
  protected readonly when = formatDateTime;
  protected readonly author = inventoryAuthor;

  constructor() {
    effect(() => {
      void this.lookups.ensure(
        'emplacements',
        this.rows().map((row) => row.emplacementConstateId),
      );
    });
  }

  protected place(id: string): string {
    return this.lookups.labelOf('emplacements', id) || '—';
  }

  protected async download(row: InventoryEntry): Promise<void> {
    if (!row.photoDocumentId) {
      return;
    }
    this.busyId.set(row.id);
    try {
      const blob = await firstValueFrom(this.api.getBlob(`/documents/${row.photoDocumentId}/download`));
      const extension = blob.type === 'image/png' ? 'png' : 'jpg';
      saveBlob(blob, `photo-inventaire.${extension}`);
    } catch (error) {
      this.notifier.error(toApiError(error).message);
    } finally {
      this.busyId.set(null);
    }
  }
}
