import { Component, computed, inject, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatTab, MatTabContent, MatTabGroup } from '@angular/material/tabs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { Campaign, StartedCampaign } from '../../core/api/models/inventories';
import { PersonRef } from '../../core/api/models/transfers';
import { SessionStore } from '../../core/auth/session-store';
import { Confirmer } from '../../core/ui/confirm-dialog';
import { formatDate, formatDateTime } from '../../core/ui/date-format';
import { DocumentsPanel } from '../../core/ui/documents-panel';
import { saveBlob } from '../../core/ui/download';
import { Icon } from '../../core/ui/icon';
import { CAMPAIGN_ROLE, CAMPAIGN_STATUS, statusLabel } from '../../core/ui/labels';
import { Notifier } from '../../core/ui/notifier';
import { ProgressBar } from '../../core/ui/progress-bar';
import { StatusTag } from '../../core/ui/status-tag';
import {
  CampaignActionData,
  CampaignActionDialog,
  CampaignDialogAction,
} from './campaign-action-dialog';
import { CampaignGapsTab } from './campaign-gaps-tab';
import { CampaignLinesTab } from './campaign-lines-tab';
import { CampaignProgressTab } from './campaign-progress-tab';
import {
  availableActions,
  CampaignAction,
  canAttachDocument,
  canDetachDocument,
  canScan,
} from './campaign-rules';
import { CampaignScanPanel } from './campaign-scan-panel';

interface ActionView {
  label: string;
  icon: 'edit' | 'play_arrow' | 'check' | 'close' | 'delete';
  /** Action principale de l'étape (bouton plein) ou secondaire (bouton à contour). */
  primary: boolean;
  danger: boolean;
}

const ACTION_VIEW: Record<CampaignAction, ActionView> = {
  modifier: { label: 'Modifier', icon: 'edit', primary: false, danger: false },
  demarrer: { label: 'Démarrer', icon: 'play_arrow', primary: true, danger: false },
  cloturer: { label: 'Clôturer', icon: 'check', primary: true, danger: false },
  annuler: { label: 'Annuler la campagne', icon: 'close', primary: false, danger: true },
  supprimer: { label: 'Supprimer', icon: 'delete', primary: false, danger: true },
};

/**
 * Fiche d'une campagne : une barre d'actions selon le statut et les droits, puis des onglets
 * Synthèse, Avancement, Lignes, Écarts, Scanner et Documents.
 */
@Component({
  selector: 'app-campaign-detail-page',
  imports: [
    RouterLink,
    MatButton,
    MatTabGroup,
    MatTab,
    MatTabContent,
    Icon,
    StatusTag,
    ProgressBar,
    DocumentsPanel,
    CampaignProgressTab,
    CampaignLinesTab,
    CampaignGapsTab,
    CampaignScanPanel,
  ],
  templateUrl: './campaign-detail-page.html',
  styleUrl: './campaign-detail-page.css',
})
export class CampaignDetailPage {
  private readonly api = inject(ApiClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly confirmer = inject(Confirmer);
  private readonly notifier = inject(Notifier);
  protected readonly session = inject(SessionStore);

  protected readonly id = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id') ?? '')),
    {
      initialValue: this.route.snapshot.paramMap.get('id') ?? '',
    },
  );

  protected readonly campaign = resource({
    params: () => this.id(),
    loader: ({ params }) =>
      firstValueFrom(this.api.get<Campaign>(`/campagnes-inventaire/${params}`)),
  });

  /** La fiche reste affichée pendant un rechargement (après une action du circuit ou un scan). */
  protected readonly current = computed(() =>
    this.campaign.hasValue() ? this.campaign.value() : undefined,
  );
  protected readonly errorLine = computed(() => {
    const error: unknown = this.campaign.error();
    return error ? toApiError(error).message : null;
  });

  protected readonly actions = computed<CampaignAction[]>(() => {
    const campaign = this.current();
    return campaign
      ? availableActions({
          statut: campaign.statut,
          has: (permission) => this.session.has(permission),
        })
      : [];
  });
  protected readonly view = ACTION_VIEW;

  protected readonly canExport = computed(
    () =>
      this.session.has('import-export:exporter') && this.session.has('campagnes-inventaire:read'),
  );
  protected readonly showFollowUp = computed(() => {
    const statut = this.current()?.statut;
    return statut !== undefined && statut !== 'PLANIFIEE';
  });
  protected readonly showScanner = computed(() => {
    const statut = this.current()?.statut;
    return (
      statut !== undefined && canScan(statut) && this.session.has('campagnes-inventaire:scanner')
    );
  });
  protected readonly showDocuments = computed(() => this.session.has('documents:read'));
  protected readonly canAttach = computed(() => {
    const statut = this.current()?.statut;
    return statut === undefined || canAttachDocument(statut);
  });
  protected readonly canDetach = computed(() => {
    const statut = this.current()?.statut;
    return statut === undefined || canDetachDocument(statut);
  });
  protected readonly busy = signal(false);

  protected readonly status = (value: string) => statusLabel(CAMPAIGN_STATUS, value);
  protected readonly role = (value: string) => statusLabel(CAMPAIGN_ROLE, value);
  protected readonly day = formatDate;
  protected readonly date = formatDateTime;

  protected person(person: PersonRef | null): string {
    return person ? `${person.prenom} ${person.nom}`.trim() : '';
  }

  protected async run(action: CampaignAction, campaign: Campaign): Promise<void> {
    switch (action) {
      case 'demarrer':
        return this.start(campaign);
      case 'supprimer':
        return this.remove(campaign);
      case 'cloturer':
      case 'annuler':
        return this.decide(action, campaign);
      case 'modifier':
        await this.router.navigate(['/inventaires', campaign.id, 'modifier']);
        return;
    }
  }

  private async start(campaign: Campaign): Promise<void> {
    let generated = 0;
    const done = await this.confirmer.ask({
      title: 'Démarrer cette campagne ?',
      message:
        'Les biens en stock, en service ou en maintenance du périmètre deviennent des lignes à vérifier, et les agents peuvent scanner. Le périmètre ne pourra plus être modifié.',
      confirmLabel: 'Démarrer',
      action: async () => {
        const started = await firstValueFrom(
          this.api.post<StartedCampaign>(`/campagnes-inventaire/${campaign.id}/demarrer`, {
            version: campaign.version,
          }),
        );
        generated = started.lignesGenerees;
      },
    });
    if (done) {
      this.notifier.success(
        `Campagne ${campaign.code} démarrée : ${generated} ligne${generated > 1 ? 's' : ''} à vérifier.`,
      );
      this.campaign.reload();
    }
  }

  private async remove(campaign: Campaign): Promise<void> {
    const done = await this.confirmer.ask({
      title: 'Supprimer cette campagne ?',
      message: `${campaign.code} sera supprimée. Aucun bien n’est touché.`,
      confirmLabel: 'Supprimer',
      danger: true,
      action: () => firstValueFrom(this.api.delete(`/campagnes-inventaire/${campaign.id}`)),
    });
    if (done) {
      this.notifier.success(`Campagne ${campaign.code} supprimée.`);
      await this.router.navigate(['/inventaires']);
    }
  }

  private async decide(action: CampaignDialogAction, campaign: Campaign): Promise<void> {
    const ref = this.dialog.open<CampaignActionDialog, CampaignActionData, boolean>(
      CampaignActionDialog,
      {
        data: {
          campaign,
          action,
          canForce: this.session.has('campagnes-inventaire:forcer-cloture'),
        },
        width: '480px',
        maxWidth: '92vw',
        autoFocus: 'dialog',
      },
    );
    const saved = await firstValueFrom(ref.afterClosed());
    // Même sans enregistrement : un conflit de version veut dire que la fiche est périmée.
    this.campaign.reload();
    if (saved === true) {
      this.notifier.success(
        `Campagne ${campaign.code} ${action === 'cloturer' ? 'clôturée' : 'annulée'}.`,
      );
    }
  }

  protected async exportReport(campaign: Campaign): Promise<void> {
    this.busy.set(true);
    try {
      const file = await firstValueFrom(
        this.api.getBlob(`/campagnes-inventaire/${campaign.id}/rapport`),
      );
      saveBlob(file, `rapport-${campaign.code}.xlsx`);
    } catch (error) {
      this.notifier.error(toApiError(error).message);
    } finally {
      this.busy.set(false);
    }
  }

  /** Un scan, une validation ou une application ont changé les chiffres : on recharge la fiche. */
  protected refresh(): void {
    this.campaign.reload();
  }
}
