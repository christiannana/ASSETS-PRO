import { Component, computed, inject, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatTab, MatTabContent, MatTabGroup } from '@angular/material/tabs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { AssetPlace } from '../../core/api/models/assets';
import { PersonRef, Transfer } from '../../core/api/models/transfers';
import { SessionStore } from '../../core/auth/session-store';
import { Confirmer } from '../../core/ui/confirm-dialog';
import { formatDateTime } from '../../core/ui/date-format';
import { DocumentsPanel } from '../../core/ui/documents-panel';
import { saveBlob } from '../../core/ui/download';
import { Icon } from '../../core/ui/icon';
import {
  ASSET_CONDITION,
  ASSET_STATUS,
  statusLabel,
  TRANSFER_STATUS,
  TRANSFER_TYPE,
} from '../../core/ui/labels';
import { Notifier } from '../../core/ui/notifier';
import { StatusTag } from '../../core/ui/status-tag';
import { availableActions, TransferAction } from './transfer-actions';
import { DecisionAction, TransferActionData, TransferActionDialog } from './transfer-action-dialog';

interface ActionView {
  label: string;
  icon: 'edit' | 'send' | 'check' | 'cancel' | 'close' | 'play_arrow' | 'delete';
  /** Action principale de l'étape (bouton plein) ou secondaire (bouton à contour). */
  primary: boolean;
  danger: boolean;
}

const ACTION_VIEW: Record<TransferAction, ActionView> = {
  modifier: { label: 'Modifier', icon: 'edit', primary: false, danger: false },
  soumettre: { label: 'Soumettre', icon: 'send', primary: true, danger: false },
  valider: { label: 'Valider', icon: 'check', primary: true, danger: false },
  rejeter: { label: 'Rejeter', icon: 'cancel', primary: false, danger: true },
  executer: { label: 'Exécuter', icon: 'play_arrow', primary: true, danger: false },
  annuler: { label: 'Annuler le transfert', icon: 'close', primary: false, danger: true },
  supprimer: { label: 'Supprimer', icon: 'delete', primary: false, danger: true },
};

/** Fiche d'un transfert : une seule barre d'actions selon le statut et les droits, biens et documents. */
@Component({
  selector: 'app-transfer-detail-page',
  imports: [
    RouterLink,
    MatButton,
    MatTabGroup,
    MatTab,
    MatTabContent,
    Icon,
    StatusTag,
    DocumentsPanel,
  ],
  templateUrl: './transfer-detail-page.html',
  styleUrl: './transfer-detail-page.css',
})
export class TransferDetailPage {
  private readonly api = inject(ApiClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly confirmer = inject(Confirmer);
  private readonly notifier = inject(Notifier);
  protected readonly session = inject(SessionStore);

  private readonly id = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id') ?? '')),
    {
      initialValue: this.route.snapshot.paramMap.get('id') ?? '',
    },
  );

  protected readonly transfer = resource({
    params: () => this.id(),
    loader: ({ params }) => firstValueFrom(this.api.get<Transfer>(`/transferts/${params}`)),
  });

  /** La fiche reste affichée pendant un rechargement (après une action du circuit). */
  protected readonly current = computed(() =>
    this.transfer.hasValue() ? this.transfer.value() : undefined,
  );
  protected readonly errorLine = computed(() => {
    const error: unknown = this.transfer.error();
    return error ? toApiError(error).message : null;
  });

  protected readonly actions = computed<TransferAction[]>(() => {
    const transfer = this.current();
    if (!transfer) {
      return [];
    }
    return availableActions({
      statut: transfer.statut,
      demandeurId: transfer.demandeur?.id ?? null,
      userId: this.session.me()?.id ?? null,
      has: (permission) => this.session.has(permission),
    });
  });
  protected readonly view = ACTION_VIEW;

  protected readonly canExport = computed(
    () => this.session.has('import-export:exporter') && this.session.has('transferts:read'),
  );
  protected readonly showDocuments = computed(() => this.session.has('documents:read'));
  protected readonly canOpenAsset = computed(() => this.session.has('biens:read'));
  protected readonly busy = signal(false);

  /** L'API refuse l'ajout d'un document à un transfert annulé, et le retrait sur un transfert terminé. */
  protected readonly canAttach = computed(() => this.current()?.statut !== 'ANNULE');
  protected readonly canDetach = computed(() => {
    const statut = this.current()?.statut;
    return statut !== 'EXECUTE' && statut !== 'ANNULE';
  });

  protected readonly status = (value: string) => statusLabel(TRANSFER_STATUS, value);
  protected readonly kind = (value: string) => statusLabel(TRANSFER_TYPE, value);
  protected readonly assetStatus = (value: string) => statusLabel(ASSET_STATUS, value);
  protected readonly condition = (value: string) => statusLabel(ASSET_CONDITION, value);
  protected readonly date = formatDateTime;

  protected person(person: PersonRef | null): string {
    return person ? `${person.prenom} ${person.nom}`.trim() : '';
  }

  protected path(place: AssetPlace | null): string {
    return place
      ? [place.site, place.localisation, place.zone, place.emplacement]
          .map((level) => level.nom)
          .join(' › ')
      : '';
  }

  protected async run(action: TransferAction, transfer: Transfer): Promise<void> {
    switch (action) {
      case 'soumettre':
        return this.submit(transfer);
      case 'executer':
        return this.execute(transfer);
      case 'supprimer':
        return this.remove(transfer);
      case 'valider':
      case 'rejeter':
      case 'annuler':
        return this.decide(action, transfer);
      case 'modifier':
        await this.router.navigate(['/transferts', transfer.id, 'modifier']);
        return;
    }
  }

  private async submit(transfer: Transfer): Promise<void> {
    const done = await this.confirmer.ask({
      title: 'Soumettre ce transfert ?',
      message: `Les biens (${transfer.nombreBiens}) sont réservés et le brouillon n’est plus modifiable. Un responsable doit ensuite le valider.`,
      confirmLabel: 'Soumettre',
      action: () =>
        firstValueFrom(
          this.api.post(`/transferts/${transfer.id}/soumettre`, { version: transfer.version }),
        ),
    });
    if (done) {
      this.notifier.success(`Transfert ${transfer.reference} soumis.`);
      this.transfer.reload();
    }
  }

  /** C'est le moment où les biens bougent : le dialogue rappelle leur nombre. */
  private async execute(transfer: Transfer): Promise<void> {
    const done = await this.confirmer.ask({
      title: 'Exécuter ce transfert ?',
      message: `Cette action déplace ${this.biens(transfer.nombreBiens)} : lieu, service et responsable changent selon la destination. Elle est définitive.`,
      confirmLabel: 'Exécuter',
      action: () =>
        firstValueFrom(
          this.api.post(`/transferts/${transfer.id}/executer`, { version: transfer.version }),
        ),
    });
    if (done) {
      this.notifier.success(`Transfert ${transfer.reference} exécuté.`);
      this.transfer.reload();
    }
  }

  private async remove(transfer: Transfer): Promise<void> {
    const done = await this.confirmer.ask({
      title: 'Supprimer ce brouillon ?',
      message: `${transfer.reference} sera supprimé. Les biens n’ont pas été touchés.`,
      confirmLabel: 'Supprimer',
      danger: true,
      action: () => firstValueFrom(this.api.delete(`/transferts/${transfer.id}`)),
    });
    if (done) {
      this.notifier.success(`Transfert ${transfer.reference} supprimé.`);
      await this.router.navigate(['/transferts']);
    }
  }

  private async decide(action: DecisionAction, transfer: Transfer): Promise<void> {
    const ref = this.dialog.open<TransferActionDialog, TransferActionData, boolean>(
      TransferActionDialog,
      {
        data: { transfer, action },
        width: '480px',
        maxWidth: '92vw',
        autoFocus: 'dialog',
      },
    );
    const saved = await firstValueFrom(ref.afterClosed());
    // Même sans enregistrement : un conflit de version veut dire que la fiche est périmée.
    this.transfer.reload();
    if (saved === true) {
      const done = { valider: 'validé', rejeter: 'rejeté', annuler: 'annulé' }[action];
      this.notifier.success(`Transfert ${transfer.reference} ${done}.`);
    }
  }

  protected async exportSheet(transfer: Transfer): Promise<void> {
    this.busy.set(true);
    try {
      const file = await firstValueFrom(
        this.api.getBlob(`/import-export/transferts/${transfer.id}/exporter`),
      );
      saveBlob(file, `transfert-${transfer.reference}.xlsx`);
    } catch (error) {
      this.notifier.error(toApiError(error).message);
    } finally {
      this.busy.set(false);
    }
  }

  private biens(count: number): string {
    return `${count} bien${count > 1 ? 's' : ''}`;
  }
}
