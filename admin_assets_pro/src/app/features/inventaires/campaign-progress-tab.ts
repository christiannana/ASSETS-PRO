import { Component, computed, inject, input, resource } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { CampaignProgress, LineStatus } from '../../core/api/models/inventories';
import { PersonRef } from '../../core/api/models/transfers';
import { formatDateTime } from '../../core/ui/date-format';
import { Icon } from '../../core/ui/icon';
import { LINE_STATUS, statusLabel } from '../../core/ui/labels';
import { ProgressBar } from '../../core/ui/progress-bar';
import { StatusTag } from '../../core/ui/status-tag';

const STATUS_ORDER: readonly LineStatus[] = [
  'A_VERIFIER',
  'TROUVE',
  'DEPLACE',
  'ETAT_DIFFERENT',
  'NON_TROUVE',
  'SURPLUS',
];

/** Onglet « Avancement » : couverture, comptes par statut, par zone et par agent, en barres de progression. */
@Component({
  selector: 'app-campaign-progress-tab',
  imports: [MatButton, Icon, ProgressBar, StatusTag],
  templateUrl: './campaign-progress-tab.html',
  styleUrl: './campaign-progress-tab.css',
})
export class CampaignProgressTab {
  readonly campaignId = input.required<string>();

  private readonly api = inject(ApiClient);

  protected readonly progress = resource({
    params: () => this.campaignId(),
    loader: ({ params }) =>
      firstValueFrom(this.api.get<CampaignProgress>(`/campagnes-inventaire/${params}/avancement`)),
  });
  protected readonly data = computed(() =>
    this.progress.hasValue() ? this.progress.value() : undefined,
  );
  protected readonly errorLine = computed(() => {
    const error: unknown = this.progress.error();
    return error ? toApiError(error).message : null;
  });

  protected readonly statuses = computed(() => {
    const progress = this.data();
    return STATUS_ORDER.map((status) => ({
      status,
      count: progress?.parStatut[status] ?? 0,
      ...statusLabel(LINE_STATUS, status),
    }));
  });
  protected readonly date = formatDateTime;

  protected person(person: PersonRef | null): string {
    return person ? `${person.prenom} ${person.nom}`.trim() : 'Inconnu';
  }

  protected reload(): void {
    this.progress.reload();
  }
}
