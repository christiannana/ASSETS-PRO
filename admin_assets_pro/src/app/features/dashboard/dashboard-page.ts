import { Component, computed, inject, resource, signal } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { LookupService } from '../../core/api/lookups';
import { AssetStatus, BiensStatistiques } from '../../core/api/models/assets';
import { DepreciationPage } from '../../core/api/models/depreciation';
import { InventoryEntry, inventoryAuthor } from '../../core/api/models/inventories';
import { Page } from '../../core/api/models/page';
import { TransferListItem } from '../../core/api/models/transfers';
import { SessionStore } from '../../core/auth/session-store';
import { SiteContext } from '../../core/auth/site-context';
import { saveBlob } from '../../core/ui/download';
import { Icon } from '../../core/ui/icon';
import {
  ASSET_STATUS,
  ASSET_STATUS_ORDER,
  TRANSFER_STATUS,
  TRANSFER_TYPE,
  statusLabel,
} from '../../core/ui/labels';
import { IntegerPipe, MoneyPipe } from '../../core/ui/number-format';
import { Notifier } from '../../core/ui/notifier';
import { StatusTag } from '../../core/ui/status-tag';

interface StatusRow {
  statut: AssetStatus;
  label: string;
  color: string;
  nombre: number;
  part: number;
}

interface DonutSegment {
  color: string;
  length: number;
  offset: number;
}

interface BarRow {
  key: string;
  label: string;
  nombre: number;
  part: number;
}

interface CurrencyRow {
  devise: string;
  acquisition: number;
  vnc: number;
  residuel: number;
  deprecie: number;
}

const STATUS_COLOR: Record<AssetStatus, string> = {
  EN_STOCK: '#4a86c5',
  EN_SERVICE: '#1c9a6c',
  EN_MAINTENANCE: '#e09a2b',
  CEDE: '#8d9aa8',
  MIS_AU_REBUT: '#c4455d',
  PERDU: '#9c2f45',
  VOLE: '#6e1f31',
};

const EXIT_STATUS: readonly AssetStatus[] = ['CEDE', 'MIS_AU_REBUT', 'PERDU', 'VOLE'];

const MAX_LIMIT = 100;
/** Garde-fou : au-delà, le rapport est tronqué et l'utilisateur en est informé. */
const MAX_REPORT_PAGES = 100;
const PARALLEL_PAGES = 5;

const compact = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 });
const dateTime = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
const longDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full' });

@Component({
  selector: 'app-dashboard-page',
  imports: [RouterLink, MatButton, MatMenu, MatMenuItem, MatMenuTrigger, NgOptimizedImage, Icon, StatusTag, IntegerPipe, MoneyPipe],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.css',
})
export class DashboardPage {
  private readonly api = inject(ApiClient);
  private readonly site = inject(SiteContext);
  private readonly session = inject(SessionStore);
  private readonly notifier = inject(Notifier);
  private readonly lookups = inject(LookupService);

  protected readonly exercice = new Date().getFullYear();
  protected readonly today = longDate.format(new Date());
  protected readonly canReadInventories = this.session.has('inventaires:read');
  protected readonly canReadTransfers = this.session.has('transferts:read');
  protected readonly canReadDepreciation = this.session.has('amortissements:read');
  protected readonly reporting = signal(false);

  /** Les statistiques viennent de l'API telles quelles : aucun recalcul côté navigateur. */
  protected readonly stats = resource({
    params: () => ({ siteId: this.site.siteId() }),
    loader: ({ params }) =>
      firstValueFrom(
        this.api.get<BiensStatistiques>('/biens/statistiques', { siteId: params.siteId }),
      ),
  });

  /** Les blocs complémentaires sont facultatifs : une erreur les masque sans bloquer le reste. */
  protected readonly inventories = resource({
    params: () => (this.canReadInventories ? { siteId: this.site.siteId() } : undefined),
    loader: ({ params }) =>
      firstValueFrom(
        this.api.get<Page<InventoryEntry>>('/inventaires', { ...params, limit: MAX_LIMIT }),
      ),
  });

  protected readonly transfers = resource({
    params: () => (this.canReadTransfers ? { siteId: this.site.siteId() } : undefined),
    loader: ({ params }) =>
      firstValueFrom(
        this.api.get<Page<TransferListItem>>('/transferts', { ...params, limit: 6 }),
      ),
  });

  protected readonly pendingTransfers = resource({
    params: () => (this.canReadTransfers ? { siteId: this.site.siteId() } : undefined),
    loader: ({ params }) =>
      firstValueFrom(
        this.api.get<Page<TransferListItem>>('/transferts', {
          ...params,
          statut: 'SOUMIS',
          limit: 1,
        }),
      ),
  });

  protected readonly depreciation = resource({
    params: () => (this.canReadDepreciation ? { siteId: this.site.siteId() } : undefined),
    loader: ({ params }) =>
      firstValueFrom(
        this.api.get<DepreciationPage>('/amortissements', {
          ...params,
          exercice: this.exercice,
          limit: 1,
        }),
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
        color: STATUS_COLOR[statut],
        nombre,
        part: data.total > 0 ? (nombre / data.total) * 100 : 0,
      };
    });
  });

  protected readonly segments = computed<DonutSegment[]>(() => {
    let offset = 0;
    const result: DonutSegment[] = [];
    for (const row of this.rows()) {
      if (row.part > 0) {
        result.push({ color: row.color, length: row.part, offset });
        offset += row.part;
      }
    }
    return result;
  });

  private count(statuses: readonly AssetStatus[]): number {
    return this.rows()
      .filter((row) => statuses.includes(row.statut))
      .reduce((sum, row) => sum + row.nombre, 0);
  }

  protected readonly inService = computed(() => this.count(['EN_SERVICE']));
  protected readonly inMaintenance = computed(() => this.count(['EN_MAINTENANCE']));
  protected readonly exited = computed(() => this.count(EXIT_STATUS));
  protected readonly lost = computed(() => this.count(['PERDU', 'VOLE']));

  protected readonly serviceRate = computed(() => {
    const total = this.stats.value()?.total ?? 0;
    return total > 0 ? (this.inService() / total) * 100 : 0;
  });

  protected readonly currencies = computed<CurrencyRow[]>(() =>
    (this.stats.value()?.valeurs ?? []).map((item) => {
      const residuel = item.valeurAcquisition > 0 ? (item.vnc / item.valeurAcquisition) * 100 : 0;
      return {
        devise: item.devise,
        acquisition: item.valeurAcquisition,
        vnc: item.vnc,
        residuel: Math.min(100, Math.max(0, residuel)),
        deprecie: Math.min(100, Math.max(0, 100 - residuel)),
      };
    }),
  );

  protected readonly families = computed(() => this.bars(this.stats.value()?.parFamille, 'libelle'));
  protected readonly sites = computed(() => this.bars(this.stats.value()?.parSite, 'nom'));

  protected readonly conditions = computed(() => {
    const entries = this.inventories.value()?.data ?? [];
    const counts = new Map<string, number>();
    for (const entry of entries) {
      const key = dashboardCondition(entry.etatConstate);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return DASHBOARD_CONDITIONS.map((item) => ({
      key: item.key,
      label: item.label,
      tone: item.tone,
      nombre: counts.get(item.key) ?? 0,
      part: entries.length > 0 ? ((counts.get(item.key) ?? 0) / entries.length) * 100 : 0,
    }));
  });

  protected readonly latestInventories = computed(() => (this.inventories.value()?.data ?? []).slice(0, 5));

  protected readonly topCategories = computed(() => {
    const groups = [...(this.depreciation.value()?.totaux.parCategorie ?? [])]
      .filter((group) => (group.totalDotation ?? 0) > 0)
      .sort((a, b) => (b.totalDotation ?? 0) - (a.totalDotation ?? 0))
      .slice(0, 4);
    const max = groups[0]?.totalDotation ?? 0;
    return groups.map((group) => ({
      key: group.id ?? 'sans',
      label: group.libelle ?? 'Sans catégorie',
      value: group.totalDotation ?? 0,
      part: max > 0 ? ((group.totalDotation ?? 0) / max) * 100 : 0,
    }));
  });

  private bars<T extends { id: string; nombre: number }>(
    items: T[] | undefined,
    labelKey: keyof T,
  ): BarRow[] {
    const sorted = [...(items ?? [])].sort((a, b) => b.nombre - a.nombre).slice(0, 8);
    const max = sorted[0]?.nombre ?? 0;
    return sorted.map((item) => ({
      key: item.id,
      label: String(item[labelKey]),
      nombre: item.nombre,
      part: max > 0 ? (item.nombre / max) * 100 : 0,
    }));
  }

  protected short(value: number | null | undefined): string {
    return value === null || value === undefined ? '—' : compact.format(value);
  }

  protected pct(value: number, digits: number): string {
    return value.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  protected when(iso: string | null): string {
    return iso ? dateTime.format(new Date(iso)) : '—';
  }

  protected author(entry: InventoryEntry): string {
    return inventoryAuthor(entry);
  }

  protected conditionOf(value: string) {
    const key = dashboardCondition(value);
    return DASHBOARD_CONDITIONS.find((item) => item.key === key) ?? DASHBOARD_CONDITIONS[0];
  }

  protected transferStatus(value: string) {
    return statusLabel(TRANSFER_STATUS, value);
  }

  protected transferType(value: string): string {
    return statusLabel(TRANSFER_TYPE, value).label;
  }

  protected reload(): void {
    this.stats.reload();
    this.inventories.reload();
    this.transfers.reload();
    this.pendingTransfers.reload();
    this.depreciation.reload();
  }

  /** PDF mis en page, ou CSV (UTF-8 avec BOM, séparateur « ; ») que Excel ouvre directement. */
  protected async downloadInventoryReport(format: 'pdf' | 'csv'): Promise<void> {
    if (this.reporting()) {
      return;
    }
    this.reporting.set(true);
    try {
      const query = { siteId: this.site.siteId(), limit: MAX_LIMIT };
      const first = await firstValueFrom(
        this.api.get<Page<InventoryEntry>>('/inventaires', { ...query, page: 1 }),
      );
      const rows = [...first.data];
      const lastPage = Math.min(first.meta.totalPages, MAX_REPORT_PAGES);
      for (let start = 2; start <= lastPage; start += PARALLEL_PAGES) {
        const batch: Promise<Page<InventoryEntry>>[] = [];
        for (let page = start; page < start + PARALLEL_PAGES && page <= lastPage; page++) {
          batch.push(firstValueFrom(this.api.get<Page<InventoryEntry>>('/inventaires', { ...query, page })));
        }
        for (const result of await Promise.all(batch)) {
          rows.push(...result.data);
        }
      }
      await this.lookups.ensure(
        'emplacements',
        rows.map((row) => row.emplacementConstateId),
      );
      const header = [
        'Date du relevé',
        'Code du bien',
        'Désignation',
        'État constaté',
        'Emplacement constaté',
        'Relevé par',
        'Commentaire',
      ];
      const lines = rows.map((row) => [
        dateTime.format(new Date(row.constateLe)),
        row.codeBien,
        row.designation,
        this.conditionOf(row.etatConstate).label,
        this.lookups.labelOf('emplacements', row.emplacementConstateId),
        inventoryAuthor(row),
        row.commentaire ?? '',
      ]);
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      if (format === 'pdf') {
        const { buildInventoryReportPdf } = await import('./inventory-report-pdf');
        const counts = new Map<string, number>();
        for (const row of rows) {
          const key = dashboardCondition(row.etatConstate);
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        const pdf = await buildInventoryReportPdf({
          scope: this.scopeLabel() ? `Site : ${this.scopeLabel()}` : 'Ensemble du périmètre',
          generatedAt: new Date(),
          total: first.meta.total,
          header,
          lines,
          conditions: DASHBOARD_CONDITIONS.map((item) => ({
            label: item.label,
            nombre: counts.get(item.key) ?? 0,
          })),
        });
        saveBlob(pdf, `rapport-inventaires-${stamp}.pdf`);
      } else {
        const csv = [header, ...lines].map((line) => line.map(csvCell).join(';')).join('\r\n');
        saveBlob(
          new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }),
          `rapport-inventaires-${stamp}.csv`,
        );
      }
      if (first.meta.totalPages > MAX_REPORT_PAGES) {
        this.notifier.success(
          `Rapport téléchargé (${rows.length} derniers relevés sur ${first.meta.total}).`,
        );
      } else {
        this.notifier.success(`Rapport téléchargé : ${rows.length} relevé(s).`);
      }
    } catch (error) {
      this.notifier.error(toApiError(error).message);
    } finally {
      this.reporting.set(false);
    }
  }
}

function csvCell(value: string): string {
  // Neutralise l'interprétation d'une formule par le tableur.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Les seuls états suivis sur le tableau de bord. */
const DASHBOARD_CONDITIONS = [
  { key: 'BON', label: 'Bon état', tone: 'success' },
  { key: 'DEFECTUEUX', label: 'Défectueux', tone: 'warning' },
  { key: 'HORS_SERVICE', label: 'Hors service', tone: 'danger' },
] as const;

/** Neuf et usagé, encore présents dans d'anciens relevés, comptent comme un bon état. */
function dashboardCondition(value: string): (typeof DASHBOARD_CONDITIONS)[number]['key'] {
  if (value === 'DEFECTUEUX' || value === 'HORS_SERVICE') {
    return value;
  }
  return 'BON';
}
