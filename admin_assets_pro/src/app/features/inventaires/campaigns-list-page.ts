import { Component, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import {
  MatDatepicker,
  MatDatepickerInput,
  MatDatepickerInputEvent,
  MatDatepickerToggle,
} from '@angular/material/datepicker';
import { MatFormField, MatLabel, MatPrefix, MatSuffix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { MatOption, MatSelect } from '@angular/material/select';
import {
  MatCell,
  MatCellDef,
  MatColumnDef,
  MatHeaderCell,
  MatHeaderCellDef,
  MatHeaderRow,
  MatHeaderRowDef,
  MatRow,
  MatRowDef,
  MatTable,
} from '@angular/material/table';
import { MatTooltip } from '@angular/material/tooltip';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { QueryValue } from '../../core/api/http-params';
import { CampaignListItem } from '../../core/api/models/inventories';
import { Page } from '../../core/api/models/page';
import { PersonRef } from '../../core/api/models/transfers';
import { SessionStore } from '../../core/auth/session-store';
import { formatDate, toIsoDate } from '../../core/ui/date-format';
import { Icon } from '../../core/ui/icon';
import { CAMPAIGN_STATUS, optionsOf, statusLabel } from '../../core/ui/labels';
import { PageHeader } from '../../core/ui/page-header';
import { ProgressBar } from '../../core/ui/progress-bar';
import { StatusTag } from '../../core/ui/status-tag';
import { FilterSelect } from '../referentials/shared/filter-select';
import { FilterDef, FilterValues } from '../referentials/shared/referential-config';

const PAGE_SIZES = [20, 50, 100];
const SEARCH_DELAY_MS = 300;

const SORTS = [
  { value: 'dateDebut', label: 'Date de début' },
  { value: 'dateFin', label: 'Date de fin' },
  { value: 'code', label: 'Code' },
  { value: 'statut', label: 'Statut' },
  { value: 'createdAt', label: 'Date de création' },
];

/** Liste des campagnes d'inventaire : filtres de l'API, tri et pagination côté serveur. */
@Component({
  selector: 'app-campaigns-list-page',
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
    ProgressBar,
    FilterSelect,
  ],
  templateUrl: './campaigns-list-page.html',
  styleUrl: './campaigns-list-page.css',
})
export class CampaignsListPage {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  protected readonly session = inject(SessionStore);

  protected readonly columns = [
    'code',
    'libelle',
    'statut',
    'periode',
    'responsable',
    'avancement',
  ];
  protected readonly pageSizes = PAGE_SIZES;
  protected readonly sorts = SORTS;

  protected readonly filterDefs: FilterDef[] = [
    { key: 'statut', label: 'Statut', options: optionsOf(CAMPAIGN_STATUS) },
  ];

  protected readonly searchText = signal('');
  private readonly search = signal('');
  protected readonly filters = signal<FilterValues>({});
  protected readonly dateFrom = signal<Date | null>(null);
  protected readonly dateTo = signal<Date | null>(null);
  protected readonly sortField = signal('dateDebut');
  protected readonly sortDescending = signal(true);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(PAGE_SIZES[0]);
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  private readonly query = computed<Record<string, QueryValue>>(() => {
    const query: Record<string, QueryValue> = { search: this.search() };
    for (const [key, value] of Object.entries(this.filters())) {
      query[key] = value;
    }
    query['du'] = toIsoDate(this.dateFrom());
    query['au'] = toIsoDate(this.dateTo());
    query['page'] = this.pageIndex() + 1;
    query['limit'] = this.pageSize();
    query['sort'] = `${this.sortField()}:${this.sortDescending() ? 'desc' : 'asc'}`;
    return query;
  });

  protected readonly list = resource({
    params: () => this.query(),
    loader: ({ params }) =>
      firstValueFrom(this.api.get<Page<CampaignListItem>>('/campagnes-inventaire', params)),
  });

  /** Garde les lignes précédentes pendant un rechargement : pas de clignotement du tableau. */
  protected readonly page = linkedSignal<
    Page<CampaignListItem> | undefined,
    Page<CampaignListItem> | undefined
  >({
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
      this.dateTo() !== null,
  );
  protected readonly canCreate = computed(() => this.session.has('campagnes-inventaire:create'));

  protected readonly status = (value: string) => statusLabel(CAMPAIGN_STATUS, value);
  protected readonly date = formatDate;

  protected person(person: PersonRef | null): string {
    return person ? `${person.prenom} ${person.nom}`.trim() : '';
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
    this.filters.set({});
    this.dateFrom.set(null);
    this.dateTo.set(null);
    this.pageIndex.set(0);
  }

  protected onPage(event: PageEvent): void {
    this.pageSize.set(event.pageSize);
    this.pageIndex.set(event.pageIndex);
  }

  protected reload(): void {
    this.list.reload();
  }

  protected open(row: CampaignListItem): void {
    void this.router.navigate(['/inventaires', row.id]);
  }
}
