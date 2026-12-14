import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { LookupService } from '../../core/api/lookups';
import { InventoryEntry, inventoryAuthor } from '../../core/api/models/inventories';
import { SessionStore } from '../../core/auth/session-store';
import { formatDateTime } from '../../core/ui/date-format';
import { ASSET_CONDITION, statusLabel } from '../../core/ui/labels';
import { StatusTag } from '../../core/ui/status-tag';
import { InventoryDetailDialog } from './inventory-detail-dialog';

/** Tableau de constats, partagé par le journal et l'onglet de la fiche d'un bien. */
@Component({
  selector: 'app-inventory-table',
  imports: [RouterLink, StatusTag],
  templateUrl: './inventory-table.html',
  styleUrl: './inventory-table.css',
})
export class InventoryTable {
  readonly rows = input.required<InventoryEntry[]>();
  /** La fiche d'un bien n'a pas besoin de répéter le bien sur chaque ligne. */
  readonly showAsset = input(true);

  private readonly lookups = inject(LookupService);
  private readonly session = inject(SessionStore);
  private readonly dialog = inject(MatDialog);

  protected readonly hiddenPhotos = signal<ReadonlySet<string>>(new Set());
  protected readonly canOpenAsset = computed(() => this.session.has('biens:read'));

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

  protected hidePhoto(id: string): void {
    this.hiddenPhotos.update((current) => new Set(current).add(id));
  }

  protected open(row: InventoryEntry): void {
    this.dialog.open(InventoryDetailDialog, {
      data: {
        row,
        place: this.place(row.emplacementConstateId),
        canOpenAsset: this.canOpenAsset(),
      },
      width: '760px',
      maxWidth: '94vw',
      autoFocus: false,
      panelClass: 'inventory-detail-panel',
    });
  }
}
