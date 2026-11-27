import { Component, computed, effect, inject, linkedSignal, resource, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDatepicker, MatDatepickerInput, MatDatepickerInputEvent, MatDatepickerToggle } from '@angular/material/datepicker';
import { MatFormField, MatLabel, MatPrefix, MatSuffix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatCell, MatCellDef, MatColumnDef, MatHeaderCell, MatHeaderCellDef, MatHeaderRow, MatHeaderRowDef, MatRow, MatRowDef, MatTable } from '@angular/material/table';
import { MatTooltip } from '@angular/material/tooltip';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { QueryValue } from '../../core/api/http-params';
import { AssetListItem } from '../../core/api/models/assets';
import { Page } from '../../core/api/models/page';
import { SessionStore } from '../../core/auth/session-store';
import { SiteContext } from '../../core/auth/site-context';
import { toIsoDate } from '../../core/ui/date-format';
import { saveBlob } from '../../core/ui/download';
import { Icon } from '../../core/ui/icon';
import { ASSET_CONDITION, ASSET_STATUS, optionsOf, statusLabel } from '../../core/ui/labels';
import { MoneyPipe } from '../../core/ui/number-format';
import { Notifier } from '../../core/ui/notifier';
import { PageHeader } from '../../core/ui/page-header';
import { StatusTag } from '../../core/ui/status-tag';
import { FilterSelect } from '../referentials/shared/filter-select';
import { FilterDef, FilterValues } from '../referentials/shared/referential-config';
import { parseNumber } from '../referentials/shared/form-utils';

const PAGE_SIZES = [20, 50, 100];
const SEARCH_DELAY_MS = 300;

const SORTS = [
  { value: 'codeBien', label: 'Code' },
  { value: 'designation', label: 'Désignation' },
  { value: 'dateAcquisition', label: 'Date d’acquisition' },
  { value: 'valeurAcquisition', label: 'Valeur' },
  { value: 'statut', label: 'Statut' },
];

/** Liste des biens : filtres de l'API, tri, pagination côté serveur, export Excel. */
@Component({
  selector: 'app-assets-list-page',
  imports: [
    RouterLink,
    MatButton,
    MatIconButton,
    MatFormField,
    MatLabel,
    MatPrefix,
    MatSuffix,
    MatInput,
    MatSelect,
    MatOption,
    MatPaginator,
    MatDatepicker,
    MatDatepickerInput,
    MatDatepickerToggle,
    MatTable,
    MatColumnDef,
    MatHeaderCell,
    MatHeaderCellDef,
    MatCell,
    MatCellDef,
    MatHeaderRow,
    MatHeaderRowDef,
    MatRow,
    MatRowDef,
    MatTooltip,
    Icon,
    PageHeader,
    StatusTag,
    FilterSelect,
    MoneyPipe,
  ],
  templateUrl: './assets-list-page.html',
  styleUrl: './assets-list-page.css',
})
export class AssetsListPage {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly site = inject(SiteContext);
  private readonly notifier = inject(Notifier);
  protected readonly session = inject(SessionStore);

  protected readonly columns = ['codeBien', 'designation', 'categorie', 'lieu', 'service', 'statut', 'etat', 'valeur'];
  protected readonly pageSizes = PAGE_SIZES;
  protected readonly sorts = SORTS;

  protected readonly filterDefs: FilterDef[] = [
    { key: 'statut', label: 'Statut', options: optionsOf(ASSET_STATUS) },
    { key: 'etat', label: 'État', options: optionsOf(ASSET_CONDITION) },
    { key: 'categorieId', label: 'Catégorie', options: (_values, lookups) => lookups.options('categories') },
    { key: 'siteId', label: 'Site', options: (_values, lookups) => lookups.options('sites') },
    { key: 'serviceId', label: 'Service', options: (_values, lookups) => lookups.options('services') },
    {
      key: 'avecCodeBarre',
      label: 'Code-barres',
      emptyLabel: 'Indifférent',
      options: [
        { value: 'true', label: 'Avec code-barres' },
        { value: 'false', label: 'Sans code-barres' },
      ],
    },
  ];

  protected readonly searchText = signal('');
  private readonly search = signal('');
  protected readonly filters = signal<FilterValues>({});
  protected readonly dateFrom = signal<Date | null>(null);
  protected readonly dateTo = signal<Date | null>(null);
  protected readonly valueMin = signal('');
  protected readonly valueMax = signal('');
  protected readonly showMore = signal(false);
  protected readonly sortField = signal('codeBien');
  protected readonly sortDescending = signal(false);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(PAGE_SIZES[0]);
  protected readonly exporting = signal(false);
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  private readonly queryParams = toSignal(this.route.queryParamMap.pipe(map((params) => params.get('statut'))), {
    initialValue: this.route.snapshot.queryParamMap.get('statut'),
  });

  /** Filtres envoyés à l'API, sans pagination ni tri : la même base sert à la liste et à l'export. */
  private readonly criteria = computed<Record<string, QueryValue>>(() => {
    const query: Record<string, QueryValue> = { search: this.search() };
    for (const [key, value] of Object.entries(this.filters())) {
      query[key] = value;
    }
    query['dateAcquisitionDu'] = toIsoDate(this.dateFrom());
    query['dateAcquisitionAu'] = toIsoDate(this.dateTo());
    query['valeurMin'] = parseNumber(this.valueMin());
    query['valeurMax'] = parseNumber(this.valueMax());
    return query;
  });

  private readonly query = computed<Record<string, QueryValue>>(() => ({
    ...this.criteria(),
    page: this.pageIndex() + 1,
    limit: this.pageSize(),
    sort: `${this.sortField()}:${this.sortDescending() ? 'desc' : 'asc'}`,
  }));

  protected readonly list = resource({
    params: () => this.query(),
    loader: ({ params }) => firstValueFrom(this.api.get<Page<AssetListItem>>('/biens', params)),
  });

  /** Garde les lignes précédentes pendant un rechargement : pas de clignotement du tableau. */
  protected readonly page = linkedSignal<Page<AssetListItem> | undefined, Page<AssetListItem> | undefined>({
    source: () => this.list.value(),
    computation: (value, previous) => value ?? previous?.value,
  });

  protected readonly rows = computed(() => this.page()?.data ?? []);
  protected readonly total = computed(() => this.page()?.meta.total ?? 0);
  protected readonly errorLine = computed(() => {
    const error: unknown = this.list.error();
    return error ? toApiError(error).message : null;
  });
  protected readonly hasFilters = computed(
    () =>
      this.search() !== '' ||
      Object.values(this.filters()).some((value) => value !== '') ||
      this.dateFrom() !== null ||
      this.dateTo() !== null ||
      this.valueMin() !== '' ||
      this.valueMax() !== '',
  );
  protected readonly canCreate = computed(() => this.session.has('biens:create'));
  protected readonly canExport = computed(
    () => this.session.has('import-export:exporter') && this.session.has('biens:read'),
  );

  protected readonly status = (value: string) => statusLabel(ASSET_STATUS, value);
  protected readonly condition = (value: string) => statusLabel(ASSET_CONDITION, value);

  constructor() {
    // Le site choisi dans l'en-tête sert de filtre par défaut, sans interdire d'en changer.
    effect(() => {
      const siteId = this.site.siteId();
      untracked(() => {
        if ((this.filters()['siteId'] ?? '') !== (siteId ?? '')) {
          this.filters.update((current) => ({ ...current, siteId: siteId ?? '' }));
          this.pageIndex.set(0);
        }
      });
    });
    // `?statut=EN_SERVICE` (tableau de bord) pré-filtre la liste.
    effect(() => {
      const statut = this.queryParams();
      untracked(() => {
        if (statut && statut !== (this.filters()['statut'] ?? '')) {
          this.filters.update((current) => ({ ...current, statut }));
          this.pageIndex.set(0);
        }
      });
    });
  }

  protected onSearch(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchText.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.search.set(value.trim());
      this.pageIndex.set(0);
    }, SEARCH_DELAY_MS);
  }

  protected setFilter(key: string, value: string): void {
    this.filters.update((current) => ({ ...current, [key]: value }));
    this.pageIndex.set(0);
  }

  protected setDate(target: 'from' | 'to', event: MatDatepickerInputEvent<Date>): void {
    (target === 'from' ? this.dateFrom : this.dateTo).set(event.value);
    this.pageIndex.set(0);
  }

  protected setValue(target: 'min' | 'max', event: Event): void {
    const value = (event.target as HTMLInputElement).value.trim();
    (target === 'min' ? this.valueMin : this.valueMax).set(value);
    this.pageIndex.set(0);
  }

  protected setSort(field: string): void {
    this.sortField.set(field);
    this.pageIndex.set(0);
  }

  protected toggleDirection(): void {
    this.sortDescending.update((value) => !value);
    this.pageIndex.set(0);
  }

  protected clearFilters(): void {
    clearTimeout(this.searchTimer);
    this.searchText.set('');
    this.search.set('');
    this.filters.update((current) => {
      const cleared: FilterValues = {};
      for (const key of Object.keys(current)) {
        cleared[key] = '';
      }
      return cleared;
    });
    this.dateFrom.set(null);
    this.dateTo.set(null);
    this.valueMin.set('');
    this.valueMax.set('');
    this.pageIndex.set(0);
    // Un `?statut=` encore dans l'adresse le remettrait aussitôt.
    void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
  }

  protected onPage(event: PageEvent): void {
    this.pageSize.set(event.pageSize);
    this.pageIndex.set(event.pageIndex);
  }

  protected reload(): void {
    this.list.reload();
  }

  protected open(row: AssetListItem): void {
    void this.router.navigate(['/biens', row.id]);
  }

  /** Exporte la liste courante : mêmes filtres, sans pagination (`GET /import-export/biens/exporter`). */
  protected async exportExcel(): Promise<void> {
    this.exporting.set(true);
    try {
      const sort = `${this.sortField()}:${this.sortDescending() ? 'desc' : 'asc'}`;
      const file = await firstValueFrom(
        this.api.getBlob('/import-export/biens/exporter', { ...this.criteria(), sort }),
      );
      saveBlob(file, `biens-${toIsoDate(new Date())}.xlsx`);
    } catch (error) {
      this.notifier.error(toApiError(error).message);
    } finally {
      this.exporting.set(false);
    }
  }
}
