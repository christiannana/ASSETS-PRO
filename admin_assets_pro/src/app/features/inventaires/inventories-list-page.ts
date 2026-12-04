import { Component, computed, effect, inject, linkedSignal, resource, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { QueryValue } from '../../core/api/http-params';
import { LookupService } from '../../core/api/lookups';
import { InventoryEntry } from '../../core/api/models/inventories';
import { Page } from '../../core/api/models/page';
import { SessionStore } from '../../core/auth/session-store';
import { SiteContext } from '../../core/auth/site-context';
import { fromIsoDate, toIsoDate } from '../../core/ui/date-format';
import { Icon } from '../../core/ui/icon';
import { FilterSelect } from '../referentials/shared/filter-select';
import { FilterDef, FilterValues } from '../referentials/shared/referential-config';
import { InventoryTable } from './inventory-table';

const PAGE_SIZES = [20, 50, 100];
const SEARCH_DELAY_MS = 300;

/** Journal des constats : `GET /inventaires`, du plus récent au plus ancien. */
@Component({
  selector: 'app-inventories-list-page',
  imports: [Icon, FilterSelect, InventoryTable],
  templateUrl: './inventories-list-page.html',
  styleUrl: './inventories-list-page.css',
})
export class InventoriesListPage {
  private readonly api = inject(ApiClient);
  private readonly lookups = inject(LookupService);
  private readonly site = inject(SiteContext);
  protected readonly session = inject(SessionStore);

  protected readonly pageSizes = PAGE_SIZES;
  protected readonly canPickUser = computed(() => this.session.has('users:read'));

  protected readonly searchText = signal('');
  private readonly search = signal('');
  protected readonly filters = signal<FilterValues>({});
  protected readonly dateFrom = signal<Date | null>(null);
  protected readonly dateTo = signal<Date | null>(null);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(PAGE_SIZES[0]);
  protected readonly userOptions = signal<{ value: string; label: string }[]>([]);
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly siteFilter: FilterDef = {
    key: 'siteId',
    label: 'Site',
    options: (_values, lookups) => lookups.options('sites'),
  };
  protected readonly userFilter = computed<FilterDef>(() => ({
    key: 'userId',
    label: 'Auteur',
    options: this.userOptions(),
  }));

  private readonly query = computed<Record<string, QueryValue>>(() => ({
    search: this.search(),
    siteId: this.filters()['siteId'] ?? '',
    utilisateurId: this.filters()['userId'] ?? '',
    du: toIsoDate(this.dateFrom()),
    au: toIsoDate(this.dateTo()),
    page: this.pageIndex() + 1,
    limit: this.pageSize(),
  }));

  protected readonly list = resource({
    params: () => this.query(),
    loader: ({ params }) => firstValueFrom(this.api.get<Page<InventoryEntry>>('/inventaires', params)),
  });

  protected readonly page = linkedSignal<Page<InventoryEntry> | undefined, Page<InventoryEntry> | undefined>({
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
      return '0 constat';
    }
    const start = this.pageIndex() * this.pageSize() + 1;
    const end = Math.min(total, start + this.pageSize() - 1);
    return `${start}–${end} sur ${total}`;
  });
  protected readonly activeFilters = computed(() => {
    let count = this.search() !== '' ? 1 : 0;
    count += Object.values(this.filters()).filter((value) => value !== '').length;
    if (this.dateFrom()) count += 1;
    if (this.dateTo()) count += 1;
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

  constructor() {
    effect(() => {
      const siteId = this.site.siteId();
      untracked(() => {
        if ((this.filters()['siteId'] ?? '') !== (siteId ?? '')) {
          this.filters.update((current) => ({ ...current, siteId: siteId ?? '' }));
          this.pageIndex.set(0);
        }
      });
    });
    if (this.session.has('users:read')) {
      void this.lookups.options('users').then((options) => this.userOptions.set(options));
    }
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

  protected setDate(target: 'from' | 'to', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    (target === 'from' ? this.dateFrom : this.dateTo).set(fromIsoDate(value));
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
}
