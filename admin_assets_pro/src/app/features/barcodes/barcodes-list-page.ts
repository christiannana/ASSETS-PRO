import { Component, computed, effect, ElementRef, inject, linkedSignal, resource, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { QueryValue } from '../../core/api/http-params';
import { Page } from '../../core/api/models/page';
import { SessionStore } from '../../core/auth/session-store';
import { formatDateTime, toIsoDate } from '../../core/ui/date-format';
import { saveBlob } from '../../core/ui/download';
import { Icon } from '../../core/ui/icon';
import { Notifier } from '../../core/ui/notifier';

const PAGE_SIZES = [20, 50, 100];
const SERIES_SIZE = 15;
const LABEL_LIMIT = 200;
const SEARCH_DELAY_MS = 300;

interface BarcodeRow {
  id: string;
  valeur: string;
  type: string;
  actif: boolean;
  genereLe: string;
  desactiveLe: string | null;
  bien: { id: string; codeBien: string; designation: string };
}

interface BatchResult {
  generes: number;
  ignores: number;
  erreurs: { bienId: string; message: string }[];
}

@Component({
  selector: 'app-barcodes-list-page',
  imports: [RouterLink, Icon],
  templateUrl: './barcodes-list-page.html',
  styleUrl: './barcodes-list-page.css',
})
export class BarcodesListPage {
  private readonly api = inject(ApiClient);
  private readonly notifier = inject(Notifier);
  protected readonly session = inject(SessionStore);

  protected readonly pageSizes = PAGE_SIZES;
  protected readonly seriesSize = SERIES_SIZE;
  protected readonly searchText = signal('');
  private readonly search = signal('');
  protected readonly actif = signal('');
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(PAGE_SIZES[0]);
  protected readonly generating = signal(false);
  protected readonly printing = signal(false);
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  private readonly pageBox = viewChild<ElementRef<HTMLInputElement>>('pageBox');
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly canGenerate = computed(() => this.session.has('codes-barres:create'));
  protected readonly selectedCount = computed(() => this.selected().size);
  protected readonly pageAllSelected = computed(() => {
    const rows = this.rows();
    return rows.length > 0 && rows.every((row) => this.selected().has(row.id));
  });

  private readonly query = computed<Record<string, QueryValue>>(() => ({
    search: this.search(),
    actif: this.actif() === '' ? '' : this.actif() === 'true',
    page: this.pageIndex() + 1,
    limit: this.pageSize(),
    sort: 'genereLe:desc',
  }));

  protected readonly list = resource({
    params: () => this.query(),
    loader: ({ params }) => firstValueFrom(this.api.get<Page<BarcodeRow>>('/codes-barres', params)),
  });

  protected readonly page = linkedSignal<Page<BarcodeRow> | undefined, Page<BarcodeRow> | undefined>({
    source: () => this.list.value(),
    computation: (value, previous) => value ?? previous?.value,
  });
  protected readonly rows = computed(() => this.page()?.data ?? []);
  protected readonly total = computed(() => this.page()?.meta.total ?? 0);
  protected readonly errorLine = computed(() => {
    const error: unknown = this.list.error();
    return error ? toApiError(error).message : null;
  });
  protected readonly pageCount = computed(() => {
    const total = this.total();
    return total === 0 ? 1 : Math.ceil(total / this.pageSize());
  });
  protected readonly rangeLabel = computed(() => {
    const total = this.total();
    if (total === 0) {
      return '0 code-barres';
    }
    const start = this.pageIndex() * this.pageSize() + 1;
    const end = Math.min(total, start + this.pageSize() - 1);
    return `${start}–${end} sur ${total}`;
  });

  protected readonly when = formatDateTime;

  constructor() {
    effect(() => {
      const box = this.pageBox()?.nativeElement;
      if (!box) {
        return;
      }
      const rows = this.rows();
      const selected = this.selected();
      const count = rows.filter((row) => selected.has(row.id)).length;
      box.indeterminate = count > 0 && count < rows.length;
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

  protected setActif(event: Event): void {
    this.actif.set((event.target as HTMLSelectElement).value);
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

  protected isSelected(id: string): boolean {
    return this.selected().has(id);
  }

  protected toggleRow(id: string, event: Event): void {
    const next = new Set(this.selected());
    if ((event.target as HTMLInputElement).checked) {
      next.add(id);
    } else {
      next.delete(id);
    }
    this.selected.set(next);
  }

  protected togglePage(): void {
    const next = new Set(this.selected());
    const rows = this.rows();
    const all = rows.every((row) => next.has(row.id));
    for (const row of rows) {
      if (all) {
        next.delete(row.id);
      } else {
        next.add(row.id);
      }
    }
    this.selected.set(next);
  }

  protected async printLabels(): Promise<void> {
    const ids = [...this.selected()];
    if (ids.length === 0 || this.printing()) {
      return;
    }
    if (ids.length > LABEL_LIMIT) {
      this.notifier.error(`${LABEL_LIMIT} étiquettes au plus par fichier PDF.`);
      return;
    }
    this.printing.set(true);
    try {
      const file = await firstValueFrom(this.api.postBlob('/codes-barres/etiquettes', { ids }));
      saveBlob(file, `etiquettes-codes-barres-${toIsoDate(new Date())}.pdf`);
    } catch (error) {
      this.notifier.error(toApiError(error).message);
    } finally {
      this.printing.set(false);
    }
  }

  protected async generateSeries(): Promise<void> {
    this.generating.set(true);
    try {
      const result = await firstValueFrom(
        this.api.post<BatchResult>('/codes-barres/generer-lot', { limite: SERIES_SIZE }),
      );
      if (result.generes === 0) {
        this.notifier.error('Aucun bien sans code-barres à traiter.');
      } else {
        this.notifier.success(
          `${result.generes} code-barres généré${result.generes > 1 ? 's' : ''}.`,
        );
      }
      this.list.reload();
    } catch (error) {
      this.notifier.error(toApiError(error).message);
    } finally {
      this.generating.set(false);
    }
  }
}
