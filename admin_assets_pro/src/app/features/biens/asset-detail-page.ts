import { Component, computed, inject, resource } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatTab, MatTabContent, MatTabGroup } from '@angular/material/tabs';
import { ActivatedRoute, RouterLink } from '@angular/router';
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
import { AssetExitData, AssetExitDialog } from './asset-exit-dialog';
import { AssetHistory } from './asset-history';
import { AssetPlan } from './asset-plan';
import { AssetSummary } from './asset-summary';

/** Fiche d'un bien : en-tête, actions (modifier, sortie) et cinq onglets. */
@Component({
  selector: 'app-asset-detail-page',
  imports: [
    RouterLink,
    MatButton,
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
    AssetPlan,
  ],
  templateUrl: './asset-detail-page.html',
  styleUrl: './asset-detail-page.css',
})
export class AssetDetailPage {
  private readonly api = inject(ApiClient);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  private readonly confirmer = inject(Confirmer);
  private readonly notifier = inject(Notifier);
  protected readonly session = inject(SessionStore);

  private readonly id = toSignal(this.route.paramMap.pipe(map((params) => params.get('id') ?? '')), {
    initialValue: this.route.snapshot.paramMap.get('id') ?? '',
  });

  protected readonly asset = resource({
    params: () => this.id(),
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
  protected readonly canCancelExit = computed(() => this.session.has('biens:annuler-sortie') && this.exited());
  protected readonly showDocuments = computed(() => this.session.has('documents:read'));
  protected readonly showPlan = computed(() => this.session.has('amortissements:read'));

  protected readonly status = (value: string) => statusLabel(ASSET_STATUS, value);
  protected readonly condition = (value: string) => statusLabel(ASSET_CONDITION, value);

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
      this.notifier.success(`Sortie de ${asset.codeBien} enregistrée.`);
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
      this.notifier.success(`Sortie de ${asset.codeBien} annulée.`);
      this.asset.reload();
    }
  }
}
