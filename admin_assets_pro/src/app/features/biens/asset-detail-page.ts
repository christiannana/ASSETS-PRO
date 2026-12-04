import { Component, computed, HostListener, inject, resource } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatTab, MatTabContent, MatTabGroup } from '@angular/material/tabs';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { Asset } from '../../core/api/models/assets';
import { SessionStore } from '../../core/auth/session-store';
import { Confirmer } from '../../core/ui/confirm-dialog';
import { DocumentsPanel } from '../../core/ui/documents-panel';
import { Icon } from '../../core/ui/icon';
import { ASSET_CONDITION, ASSET_STATUS, isTerminalStatus, statusLabel } from '../../core/ui/labels';
import { MoneyPipe } from '../../core/ui/number-format';
import { Notifier } from '../../core/ui/notifier';
import { StatusTag } from '../../core/ui/status-tag';
import { AssetBarcode } from './asset-barcode';
import { AssetInventories } from './asset-inventories';
import { AssetExitData, AssetExitDialog } from './asset-exit-dialog';
import { AssetHistory } from './asset-history';
import { AssetPlan } from './asset-plan';
import { AssetSummary } from './asset-summary';

export interface AssetSheetData {
  id: string;
}

/** Fiche d'un bien, affichée en dialogue : en-tête, actions et onglets de lecture. */
@Component({
  selector: 'app-asset-detail-page',
  imports: [
    MatTabGroup,
    MatTab,
    MatTabContent,
    Icon,
    StatusTag,
    MoneyPipe,
    AssetSummary,
    DocumentsPanel,
    AssetBarcode,
    AssetHistory,
    AssetInventories,
    AssetPlan,
  ],
  templateUrl: './asset-detail-page.html',
  styleUrl: './asset-detail-page.css',
  host: {
    '[class.in-dialog]': 'inDialog',
  },
})
export class AssetDetailPage {
  private readonly api = inject(ApiClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly confirmer = inject(Confirmer);
  private readonly notifier = inject(Notifier);
  private readonly sheetData = inject<AssetSheetData | null>(MAT_DIALOG_DATA, { optional: true });
  private readonly dialogRef = inject(MatDialogRef<AssetDetailPage, boolean>, { optional: true });
  protected readonly session = inject(SessionStore);
  protected readonly inDialog = this.dialogRef != null;
  private changed = false;

  private readonly routeId = toSignal(this.route.paramMap.pipe(map((params) => params.get('id') ?? '')), {
    initialValue: this.route.snapshot.paramMap.get('id') ?? '',
  });

  private readonly assetId = computed(() => this.sheetData?.id || this.routeId());

  protected readonly asset = resource({
    params: () => {
      const id = this.assetId();
      return id === '' ? undefined : id;
    },
    loader: ({ params }) => firstValueFrom(this.api.get<Asset>(`/biens/${params}`)),
  });

  /** La fiche reste affichée pendant un rechargement (après une sortie, un nouveau code…). */
  protected readonly current = computed(() => (this.asset.hasValue() ? this.asset.value() : undefined));
  protected readonly errorLine = computed(() => {
    const error: unknown = this.asset.error();
    return error ? toApiError(error).message : null;
  });

  protected readonly exited = computed(() => {
    const asset = this.current();
    return asset !== undefined && isTerminalStatus(asset.statut);
  });
  protected readonly canEdit = computed(() => this.session.has('biens:update') && !this.exited());
  protected readonly canExit = computed(() => this.session.has('biens:sortie') && !this.exited());
  protected readonly canRemove = computed(
    () => this.session.has('biens:delete') && this.current()?.codeBarreActif == null && this.current() !== undefined,
  );
  protected readonly canCancelExit = computed(() => this.session.has('biens:annuler-sortie') && this.exited());
  protected readonly showDocuments = computed(() => this.session.has('documents:read'));
  protected readonly showInventories = computed(() => this.session.has('inventaires:read'));
  protected readonly showPlan = computed(() => this.session.has('amortissements:read'));

  protected readonly status = (value: string) => statusLabel(ASSET_STATUS, value);
  protected readonly condition = (value: string) => statusLabel(ASSET_CONDITION, value);

  protected close(): void {
    if (this.dialogRef) {
      this.dialogRef.close(this.changed);
      return;
    }
    void this.router.navigate(['/biens']);
  }

  @HostListener('document:keydown.escape')
  protected closeFromKeyboard(): void {
    if (!this.inDialog) {
      this.close();
    }
  }

  protected edit(asset: Asset): void {
    this.dialogRef?.close(this.changed);
    void this.router.navigate(['/biens', asset.id, 'modifier']);
  }

  protected noteChange(): void {
    this.changed = true;
  }

  protected async openExit(asset: Asset): Promise<void> {
    const ref = this.dialog.open<AssetExitDialog, AssetExitData, boolean>(AssetExitDialog, {
      data: { asset },
      width: '480px',
      maxWidth: '92vw',
      autoFocus: 'dialog',
    });
    const saved = await firstValueFrom(ref.afterClosed());
    // Même sans enregistrement : un conflit de version veut dire que la fiche est périmée.
    this.asset.reload();
    if (saved === true) {
      this.changed = true;
      this.notifier.success(`Sortie de ${asset.codeBien} enregistrée.`);
    }
  }

  protected async remove(asset: Asset): Promise<void> {
    const done = await this.confirmer.ask({
      title: 'Supprimer ce bien ?',
      message: `${asset.codeBien} — ${asset.designation} sera retiré de la liste. La suppression reste refusée s’il a un document, un inventaire, un transfert ou un bien rattaché.`,
      confirmLabel: 'Supprimer',
      danger: true,
      action: () => firstValueFrom(this.api.delete(`/biens/${asset.id}`)),
    });
    if (done) {
      this.changed = true;
      this.notifier.success(`${asset.codeBien} supprimé.`);
      this.close();
    }
  }

  protected async cancelExit(asset: Asset): Promise<void> {
    const done = await this.confirmer.ask({
      title: 'Annuler la sortie ?',
      message: `${asset.codeBien} reviendra dans le patrimoine actif.`,
      confirmLabel: 'Annuler la sortie',
      action: () => firstValueFrom(this.api.post(`/biens/${asset.id}/annuler-sortie`, { version: asset.version })),
    });
    if (done) {
      this.changed = true;
      this.notifier.success(`Sortie de ${asset.codeBien} annulée.`);
      this.asset.reload();
    }
  }
}
