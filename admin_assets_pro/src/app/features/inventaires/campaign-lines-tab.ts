import { Component, computed, inject, input, linkedSignal, resource, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { QueryValue } from '../../core/api/http-params';
import { CampaignLine } from '../../core/api/models/inventories';
import { Page } from '../../core/api/models/page';
import { SessionStore } from '../../core/auth/session-store';
import { formatDateTime } from '../../core/ui/date-format';
import { Icon } from '../../core/ui/icon';
import { ASSET_CONDITION, LINE_STATUS, optionsOf, statusLabel } from '../../core/ui/labels';
import { StatusTag } from '../../core/ui/status-tag';
import { FilterSelect } from '../referentials/shared/filter-select';
import { FilterDef, FilterValues } from '../referentials/shared/referential-config';
import { fullPlace, LinePhoto, lineCode, personName, shortPlace } from './campaign-line-view';

const PAGE_SIZES = [20, 50, 100];
const SEARCH_DELAY_MS = 300;

/** Onglet « Lignes » : tous les biens attendus et les codes scannés, avec le filtre de statut de l'API. */
@Component({
  selector: 'app-campaign-lines-tab',
  imports: [
    MatButton,
    MatFormField,
    MatPrefix,
    MatInput,
    MatPaginator,
    Icon,
    StatusTag,
    FilterSelect,
    LinePhoto,
  ],
  templateUrl: './campaign-lines-tab.html',
  styleUrl: './campaign-lines-tab.css',
})
export class CampaignLinesTab {
  readonly campaignId = input.required<string>();

  private readonly api = inject(ApiClient);
  private readonly session = inject(SessionStore);

  protected readonly pageSizes = PAGE_SIZES;
  protected readonly filterDefs: FilterDef[] = [
    { key: 'statut', label: 'Statut', options: optionsOf(LINE_STATUS) },
  ];
  protected readonly filters = signal<FilterValues>({});
  protected readonly searchText = signal('');
  private readonly search = signal('');
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(PAGE_SIZES[0]);
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  private readonly query = computed<Record<string, QueryValue>>(() => ({
    search: this.search(),
    statut: this.filters()['statut'] ?? '',
    page: this.pageIndex() + 1,
    limit: this.pageSize(),
  }));

  protected readonly list = resource({
    params: () => ({ id: this.campaignId(), query: this.query() }),
    loader: ({ params }) =>
      firstValueFrom(
        this.api.get<Page<CampaignLine>>(`/campagnes-inventaire/${params.id}/lignes`, params.query),
      ),
  });
  protected readonly page = linkedSignal<
    Page<CampaignLine> | undefined,
    Page<CampaignLine> | undefined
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
    () => this.search() !== '' || Object.values(this.filters()).some((value) => value !== ''),
  );
  protected readonly canDownloadPhoto = computed(() => this.session.has('documents:read'));

  protected readonly status = (value: string) => statusLabel(LINE_STATUS, value);
  protected readonly condition = (value: string) => statusLabel(ASSET_CONDITION, value);
  protected readonly code = lineCode;
  protected readonly shortPlace = shortPlace;
  protected readonly fullPlace = fullPlace;
  protected readonly person = personName;
  protected readonly date = formatDateTime;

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

  protected clearFilters(): void {
    clearTimeout(this.searchTimer);
    this.searchText.set('');
    this.search.set('');
    this.filters.set({});
    this.pageIndex.set(0);
  }

  protected onPage(event: PageEvent): void {
    this.pageSize.set(event.pageSize);
    this.pageIndex.set(event.pageIndex);
  }

  protected reload(): void {
    this.list.reload();
  }
}
