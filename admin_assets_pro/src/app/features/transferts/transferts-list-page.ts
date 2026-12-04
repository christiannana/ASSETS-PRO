import { Component, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { QueryValue } from '../../core/api/http-params';
import { Page } from '../../core/api/models/page';
import { TransferListItem } from '../../core/api/models/transfers';
import { SessionStore } from '../../core/auth/session-store';
import { fromIsoDate, formatDateTime, toIsoDate } from '../../core/ui/date-format';
import { Icon } from '../../core/ui/icon';
import { optionsOf, statusLabel, TRANSFER_STATUS, TRANSFER_TYPE } from '../../core/ui/labels';
import { StatusTag } from '../../core/ui/status-tag';
import { FilterSelect } from '../referentials/shared/filter-select';
import { FilterDef, FilterValues } from '../referentials/shared/referential-config';

const PAGE_SIZES = [20, 50, 100];
const SEARCH_DELAY_MS = 300;

const SORTS = [
  { value: 'dateDemande', label: 'Date de demande' },
  { value: 'reference', label: 'Référence' },
  { value: 'statut', label: 'Statut' },
  { value: 'createdAt', label: 'Date de création' },
];

/** Liste des transferts : filtres de l'API, tri et pagination côté serveur. */
@Component({
  selector: 'app-transferts-list-page',
  imports: [RouterLink, Icon, StatusTag, FilterSelect],
  templateUrl: './transferts-list-page.html',
  styleUrl: './transferts-list-page.css',
})
export class TransfertsListPage {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  protected readonly session = inject(SessionStore);

  protected readonly columns = [
    'reference',
    'type',
    'statut',
    'biens',
    'destination',
    'demandeur',
    'date',
  ];
  protected readonly pageSizes = PAGE_SIZES;
  protected readonly sorts = SORTS;

  protected readonly filterDefs: FilterDef[] = [
    { key: 'statut', label: 'Statut', options: optionsOf(TRANSFER_STATUS) },
    { key: 'type', label: 'Type', options: optionsOf(TRANSFER_TYPE) },
  ];

  protected readonly searchText = signal('');
  private readonly search = signal('');
  protected readonly filters = signal<FilterValues>({});
  protected readonly dateFrom = signal<Date | null>(null);
  protected readonly dateTo = signal<Date | null>(null);
  protected readonly sortField = signal('dateDemande');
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
      firstValueFrom(this.api.get<Page<TransferListItem>>('/transferts', params)),
  });

  /** Garde les lignes précédentes pendant un rechargement : pas de clignotement du tableau. */
  protected readonly page = linkedSignal<
    Page<TransferListItem> | undefined,
    Page<TransferListItem> | undefined
  >({
    source: () => this.list.value(),
    computation: (value, previous) => value ?? previous?.value,
  });

  protected readonly rows = computed(() => this.page()?.data ?? []);
  protected readonly total = computed(() => this.page()?.meta.total ?? 0);
  protected readonly pageCount = computed(() => {
    const total = this.total();
    return total === 0 ? 1 : Math.ceil(total / this.pageSize());
  });
  protected readonly rangeLabel = computed(() => {
    const total = this.total();
    if (total === 0) {
      return '0 transfert';
    }
    const start = this.pageIndex() * this.pageSize() + 1;
    const end = Math.min(total, start + this.pageSize() - 1);
    return `${start}–${end} sur ${total}`;
  });
  protected readonly activeFilters = computed(() => {
    let count = this.search() !== '' ? 1 : 0;
    count += Object.values(this.filters()).filter((value) => value !== '').length;
    if (this.dateFrom()) {
      count += 1;
    }
    if (this.dateTo()) {
      count += 1;
    }
    return count;
  });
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
  protected readonly canCreate = computed(() => this.session.has('transferts:create'));

  protected readonly status = (value: string) => statusLabel(TRANSFER_STATUS, value);
  protected readonly kind = (value: string) => statusLabel(TRANSFER_TYPE, value);
  protected readonly date = formatDateTime;

  protected destination(row: TransferListItem): string {
    const place = row.emplacementDestination;
    if (place) {
      return `${place.site.nom} › ${place.emplacement.nom}`;
    }
    return row.serviceDestination?.nom ?? '';
  }

  protected person(person: TransferListItem['demandeur']): string {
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

  protected iso(date: Date | null): string {
    return toIsoDate(date);
  }

  protected selectValue(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  protected setDate(target: 'from' | 'to', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    (target === 'from' ? this.dateFrom : this.dateTo).set(fromIsoDate(value));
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

  protected setPageSize(event: Event): void {
    this.pageSize.set(Number((event.target as HTMLSelectElement).value));
    this.pageIndex.set(0);
  }

  protected previousPage(): void {
    if (this.pageIndex() > 0) {
      this.pageIndex.update((value) => value - 1);
    }
  }

  protected nextPage(): void {
    if (this.pageIndex() + 1 < this.pageCount()) {
      this.pageIndex.update((value) => value + 1);
    }
  }

  protected reload(): void {
    this.list.reload();
  }

  protected open(row: TransferListItem): void {
    void this.router.navigate(['/transferts', row.id]);
  }
}
