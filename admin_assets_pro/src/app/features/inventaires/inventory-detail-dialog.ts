import { Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { LookupService } from '../../core/api/lookups';
import { InventoryEntry, inventoryAuthor } from '../../core/api/models/inventories';
import { formatDateTime } from '../../core/ui/date-format';
import { ASSET_CONDITION, statusLabel } from '../../core/ui/labels';
import { StatusTag } from '../../core/ui/status-tag';

export interface InventoryDetailData {
  row: InventoryEntry;
  place: string;
  canOpenAsset: boolean;
}

@Component({
  selector: 'app-inventory-detail-dialog',
  imports: [MatDialogModule, RouterLink, StatusTag],
  templateUrl: './inventory-detail-dialog.html',
  styleUrl: './inventory-detail-dialog.css',
})
export class InventoryDetailDialog {
  protected readonly data = inject<InventoryDetailData>(MAT_DIALOG_DATA);
  private readonly dialog = inject(MatDialogRef<InventoryDetailDialog>);

  protected readonly photoBroken = signal(false);
  protected readonly zone = signal('…');
  protected readonly when = formatDateTime;
  protected readonly author = inventoryAuthor(this.data.row);
  protected readonly condition = statusLabel(ASSET_CONDITION, this.data.row.etatConstate);

  private readonly api = inject(ApiClient);
  private readonly lookups = inject(LookupService);

  constructor() {
    void this.loadZone();
  }

  private async loadZone(): Promise<void> {
    try {
      const place = await firstValueFrom(
        this.api.get<{ zoneId: string }>(`/emplacements/${this.data.row.emplacementConstateId}`),
      );
      await this.lookups.ensure('zones', [place.zoneId]);
      this.zone.set(this.lookups.labelOf('zones', place.zoneId) || '—');
    } catch {
      this.zone.set('—');
    }
  }

  protected close(): void {
    this.dialog.close();
  }
}
