import { Component, computed, inject, input, linkedSignal, resource, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { Asset, AssetHistoryLine } from '../../core/api/models/assets';
import { Page } from '../../core/api/models/page';
import { formatDateTime } from '../../core/ui/date-format';
import { Icon } from '../../core/ui/icon';
import { AUDIT_ACTION, statusLabel } from '../../core/ui/labels';
import { StatusTag } from '../../core/ui/status-tag';
import { describeHistory } from './asset-history-format';

const PAGE_SIZES = [20, 50, 100];

/** Onglet « Historique » : journal du bien, du plus ancien au plus récent, sans édition. */
@Component({
  selector: 'app-asset-history',
  imports: [MatButton, MatPaginator, Icon, StatusTag],
  templateUrl: './asset-history.html',
  styleUrl: './asset-history.css',
})
export class AssetHistory {
  readonly asset = input.required<Asset>();

  private readonly api = inject(ApiClient);

  protected readonly pageSizes = PAGE_SIZES;
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(PAGE_SIZES[0]);

  protected readonly history = resource({
    params: () => ({ id: this.asset().id, page: this.pageIndex() + 1, limit: this.pageSize() }),
    loader: ({ params }) =>
      firstValueFrom(
        this.api.get<Page<AssetHistoryLine>>(`/biens/${params.id}/historique`, {
          page: params.page,
          limit: params.limit,
        }),
      ),
  });

  protected readonly page = linkedSignal<Page<AssetHistoryLine> | undefined, Page<AssetHistoryLine> | undefined>({
    source: () => this.history.value(),
    computation: (value, previous) => value ?? previous?.value,
  });
  protected readonly rows = computed(() => this.page()?.data ?? []);
  protected readonly total = computed(() => this.page()?.meta.total ?? 0);
  protected readonly errorLine = computed(() => {
    const error: unknown = this.history.error();
    return error ? toApiError(error).message : null;
  });

  protected readonly action = (value: string) => statusLabel(AUDIT_ACTION, value);
  protected readonly details = describeHistory;
  protected readonly date = formatDateTime;

  protected author(line: AssetHistoryLine): string {
    const user = line.utilisateur;
    if (!user) {
      return 'Système';
    }
    return `${user.prenom ?? ''} ${user.nom ?? ''}`.trim() || 'Utilisateur inconnu';
  }

  protected onPage(event: PageEvent): void {
    this.pageSize.set(event.pageSize);
    this.pageIndex.set(event.pageIndex);
  }
}
