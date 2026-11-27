import { Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { AssetStatus, BiensStatistiques } from '../../core/api/models/assets';
import { SiteContext } from '../../core/auth/site-context';
import { Icon } from '../../core/ui/icon';
import { ASSET_STATUS, ASSET_STATUS_ORDER } from '../../core/ui/labels';
import { IntegerPipe, MoneyPipe } from '../../core/ui/number-format';
import { StatusTag } from '../../core/ui/status-tag';

interface StatusRow {
  statut: AssetStatus;
  label: string;
  tone: (typeof ASSET_STATUS)[AssetStatus]['tone'];
  nombre: number;
  part: number;
}

@Component({
  selector: 'app-dashboard-page',
  imports: [RouterLink, MatButton, Icon, StatusTag, IntegerPipe, MoneyPipe],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.css',
})
export class DashboardPage {
  private readonly api = inject(ApiClient);
  private readonly site = inject(SiteContext);

  /** Les statistiques viennent de l'API telles quelles : aucun recalcul côté navigateur. */
  protected readonly stats = resource({
    params: () => ({ siteId: this.site.siteId() }),
    loader: ({ params }) =>
      firstValueFrom(
        this.api.get<BiensStatistiques>('/biens/statistiques', { siteId: params.siteId }),
      ),
  });

  protected readonly errorMessage = computed(() => {
    const error: unknown = this.stats.error();
    return error ? toApiError(error).message : null;
  });

  protected readonly scopeLabel = computed(() => {
    const id = this.site.siteId();
    return this.site.sites().find((site) => site.id === id)?.nom ?? null;
  });

  protected readonly rows = computed<StatusRow[]>(() => {
    const data = this.stats.value();
    if (!data) {
      return [];
    }
    const counts = new Map(data.parStatut.map((item) => [item.statut, item.nombre]));
    return ASSET_STATUS_ORDER.map((statut) => {
      const nombre = counts.get(statut) ?? 0;
      return {
        statut,
        label: ASSET_STATUS[statut].label,
        tone: ASSET_STATUS[statut].tone,
        nombre,
        part: data.total > 0 ? Math.round((nombre / data.total) * 100) : 0,
      };
    });
  });

  protected readonly families = computed(() =>
    [...(this.stats.value()?.parFamille ?? [])].sort((a, b) => b.nombre - a.nombre),
  );

  protected readonly sites = computed(() =>
    [...(this.stats.value()?.parSite ?? [])].sort((a, b) => b.nombre - a.nombre),
  );

  protected reload(): void {
    this.stats.reload();
  }
}
