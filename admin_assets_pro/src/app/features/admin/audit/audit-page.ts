import { Component, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MatAutocomplete,
  MatAutocompleteSelectedEvent,
  MatAutocompleteTrigger,
} from '@angular/material/autocomplete';
import {
  MatDatepicker,
  MatDatepickerInput,
  MatDatepickerInputEvent,
  MatDatepickerToggle,
} from '@angular/material/datepicker';
import { MatFormField, MatLabel, MatPrefix, MatSuffix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption } from '@angular/material/core';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../../core/api/api-client';
import { toApiError } from '../../../core/api/api-error';
import { LookupService } from '../../../core/api/lookups';
import { AuditEntry } from '../../../core/api/models/audit';
import { AssetListItem } from '../../../core/api/models/assets';
import { Page } from '../../../core/api/models/page';
import { SessionStore } from '../../../core/auth/session-store';
import { formatDateTime, toIsoDate } from '../../../core/ui/date-format';
import { Icon } from '../../../core/ui/icon';
import { AUDIT_ACTION, optionsOf, statusLabel } from '../../../core/ui/labels';
import { PageHeader } from '../../../core/ui/page-header';
import { StatusTag } from '../../../core/ui/status-tag';
import { FilterSelect } from '../../referentials/shared/filter-select';
import { FilterDef, FilterValues } from '../../referentials/shared/referential-config';
import { AuditFilters, auditQuery, authorName, describeAudit } from './audit-view';

const PAGE_SIZES = [20, 50, 100];
const SEARCH_DELAY_MS = 300;

/** Journal des biens : lecture seule, filtres de `GET /audit/biens`. */
@Component({
  selector: 'app-audit-page',
  imports: [
    RouterLink,
    MatButton,
    MatAutocomplete,
    MatAutocompleteTrigger,
    MatDatepicker,
    MatDatepickerInput,
    MatDatepickerToggle,
    MatFormField,
    MatLabel,
    MatPrefix,
    MatSuffix,
    MatInput,
    MatOption,
    MatPaginator,
    Icon,
    PageHeader,
    StatusTag,
    FilterSelect,
  ],
  templateUrl: './audit-page.html',
  styleUrl: './audit-page.css',
})
export class AuditPage {
  private readonly api = inject(ApiClient);
  private readonly lookups = inject(LookupService);
  protected readonly session = inject(SessionStore);

  protected readonly pageSizes = PAGE_SIZES;
  protected readonly canOpenAsset = computed(() => this.session.has('biens:read'));
  protected readonly canPickUser = computed(() => this.session.has('users:read'));

  protected readonly bienId = signal('');
  protected readonly bienLabel = signal('');
  protected readonly bienText = signal('');
  private readonly bienTerm = signal('');
  private bienTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly filters = signal<FilterValues>({});
  protected readonly dateFrom = signal<Date | null>(null);
  protected readonly dateTo = signal<Date | null>(null);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(PAGE_SIZES[0]);
  protected readonly userOptions = signal<{ value: string; label: string }[]>([]);

  protected readonly actionFilter: FilterDef = {
    key: 'action',
    label: 'Action',
    options: optionsOf(AUDIT_ACTION),
  };
  protected readonly userFilter = computed<FilterDef>(() => ({
    key: 'userId',
    label: 'Utilisateur',
    options: this.userOptions(),
  }));

  private readonly criteria = computed<AuditFilters>(() => ({
    bienId: this.bienId(),
    userId: this.filters()['userId'] ?? '',
    action: this.filters()['action'] ?? '',
    du: toIsoDate(this.dateFrom()),
    au: toIsoDate(this.dateTo()),
  }));

  protected readonly journal = resource({
    params: () => ({
      filters: this.criteria(),
      page: this.pageIndex() + 1,
      limit: this.pageSize(),
    }),
    loader: ({ params }) =>
      firstValueFrom(
        this.api.get<Page<AuditEntry>>(
          '/audit/biens',
          auditQuery(params.filters, params.page, params.limit),
        ),
      ),
  });

  protected readonly page = linkedSignal<
    Page<AuditEntry> | undefined,
    Page<AuditEntry> | undefined
  >({
    source: () => this.journal.value(),
    computation: (value, previous) => value ?? previous?.value,
  });
  protected readonly rows = computed(() => this.page()?.data ?? []);
  protected readonly total = computed(() => this.page()?.meta.total ?? 0);
  protected readonly errorLine = computed(() => {
    const error: unknown = this.journal.error();
    return error ? toApiError(error).message : null;
  });
  protected readonly hasFilters = computed(
    () =>
      this.bienId() !== '' ||
      (this.filters()['userId'] ?? '') !== '' ||
      (this.filters()['action'] ?? '') !== '' ||
      this.dateFrom() !== null ||
      this.dateTo() !== null,
  );

  protected readonly suggestions = resource({
    params: () => (this.canOpenAsset() && this.bienTerm().length >= 2 ? this.bienTerm() : null),
    loader: async ({ params }) =>
      (
        await firstValueFrom(
          this.api.get<Page<AssetListItem>>('/biens', {
            search: params,
            limit: 20,
            sort: 'codeBien:asc',
          }),
        )
      ).data,
  });
  protected readonly suggestionRows = computed(() => this.suggestions.value() ?? []);

  protected readonly actionOf = (value: string) => statusLabel(AUDIT_ACTION, value);
  protected readonly details = describeAudit;
  protected readonly author = authorName;
  protected readonly when = formatDateTime;

  constructor() {
    if (this.session.has('users:read')) {
      void this.lookups.options('users').then((options) => this.userOptions.set(options));
    }
  }

  protected onBienInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.bienText.set(value);
    if (this.bienId() && value !== this.bienLabel()) {
      this.bienId.set('');
      this.bienLabel.set('');
      this.pageIndex.set(0);
    }
    clearTimeout(this.bienTimer);
    this.bienTimer = setTimeout(() => this.bienTerm.set(value.trim()), SEARCH_DELAY_MS);
  }

  protected onBienSelected(event: MatAutocompleteSelectedEvent): void {
    const asset = event.option.value as AssetListItem;
    const label = `${asset.codeBien} — ${asset.designation}`;
    this.bienId.set(asset.id);
    this.bienLabel.set(label);
    this.bienText.set(label);
    this.bienTerm.set('');
    this.pageIndex.set(0);
  }

  protected displayBien = (value: AssetListItem | string | null): string => {
    if (!value || typeof value === 'string') {
      return this.bienText();
    }
    return `${value.codeBien} — ${value.designation}`;
  };

  protected setFilter(key: string, value: string): void {
    this.filters.update((current) => ({ ...current, [key]: value }));
    this.pageIndex.set(0);
  }

  protected setDate(target: 'from' | 'to', event: MatDatepickerInputEvent<Date>): void {
    (target === 'from' ? this.dateFrom : this.dateTo).set(event.value);
    this.pageIndex.set(0);
  }

  protected clearFilters(): void {
    this.bienId.set('');
    this.bienLabel.set('');
    this.bienText.set('');
    this.bienTerm.set('');
    this.filters.set({});
    this.dateFrom.set(null);
    this.dateTo.set(null);
    this.pageIndex.set(0);
  }

  protected onPage(event: PageEvent): void {
    this.pageSize.set(event.pageSize);
    this.pageIndex.set(event.pageIndex);
  }
}
