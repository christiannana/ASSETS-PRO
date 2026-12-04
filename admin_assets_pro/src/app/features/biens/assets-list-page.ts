import { Component, computed, effect, HostListener, inject, linkedSignal, resource, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { QueryValue } from '../../core/api/http-params';
import { LookupOption, LookupService } from '../../core/api/lookups';
import { AssetListItem } from '../../core/api/models/assets';
import { Page } from '../../core/api/models/page';
import { SessionStore } from '../../core/auth/session-store';
import { SiteContext } from '../../core/auth/site-context';
import { Confirmer } from '../../core/ui/confirm-dialog';
import { toIsoDate } from '../../core/ui/date-format';
import { saveBlob } from '../../core/ui/download';
import { Icon } from '../../core/ui/icon';
import { ASSET_CONDITION, ASSET_STATUS, isTerminalStatus, optionsOf, statusLabel } from '../../core/ui/labels';
import { MoneyPipe } from '../../core/ui/number-format';
import { Notifier } from '../../core/ui/notifier';
import { FilterValues } from '../referentials/shared/referential-config';
import { parseNumber } from '../referentials/shared/form-utils';
import { AssetDetailPage, AssetSheetData } from './asset-detail-page';
import { AssetImportDialog } from './asset-import-dialog';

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
  imports: [RouterLink, Icon, MoneyPipe],
  templateUrl: './assets-list-page.html',
  styleUrl: './assets-list-page.css',
})
export class AssetsListPage {
  private readonly api = inject(ApiClient);
  private readonly lookups = inject(LookupService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly route = inject(ActivatedRoute);
  private readonly site = inject(SiteContext);
  private readonly notifier = inject(Notifier);
  private readonly confirmer = inject(Confirmer);
  protected readonly session = inject(SessionStore);

  protected readonly pageSizes = PAGE_SIZES;
  protected readonly sorts = SORTS;
  protected readonly statuses = optionsOf(ASSET_STATUS);
  protected readonly conditions = optionsOf(ASSET_CONDITION);
  protected readonly barcodeOptions = [
    { value: 'true', label: 'Avec code-barres' },
    { value: 'false', label: 'Sans code-barres' },
  ];
  protected readonly categories = signal<LookupOption[]>([]);
  protected readonly sites = signal<LookupOption[]>([]);
  protected readonly services = signal<LookupOption[]>([]);

  protected readonly searchText = signal('');
  private readonly search = signal('');
  protected readonly filters = signal<FilterValues>({});
  protected readonly dateFrom = signal('');
  protected readonly dateTo = signal('');
  protected readonly valueMin = signal('');
  protected readonly valueMax = signal('');
  protected readonly sortField = signal('codeBien');
  protected readonly sortDescending = signal(false);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(PAGE_SIZES[0]);
  protected readonly exporting = signal(false);
  /** Menu d’actions d’une ligne, positionné en `fixed` pour n’être pas coupé par le tableau. */
  protected readonly menu = signal<{ id: string; top: number; left: number } | null>(null);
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
    query['dateAcquisitionDu'] = this.dateFrom();
    query['dateAcquisitionAu'] = this.dateTo();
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
  protected readonly withoutBarcode = computed(() => this.filters()['avecCodeBarre'] === 'false');
  protected readonly hasFilters = computed(
    () =>
      this.search() !== '' ||
      Object.values(this.filters()).some((value) => value !== '') ||
      this.dateFrom() !== '' ||
      this.dateTo() !== '' ||
      this.valueMin() !== '' ||
      this.valueMax() !== '',
  );
  protected readonly canCreate = computed(() => this.session.has('biens:create'));
  protected readonly canImport = computed(() => this.session.has('import-export:importer'));
  protected readonly canDelete = computed(() => this.session.has('biens:delete'));
  protected readonly menuRow = computed(() => {
    const id = this.menu()?.id;
    return id ? this.rows().find((row) => row.id === id) : undefined;
  });
  protected readonly canExport = computed(
    () => this.session.has('import-export:exporter') && this.session.has('biens:read'),
  );

  protected readonly activeFilters = computed(() => {
    let count = this.search() !== '' ? 1 : 0;
    count += Object.values(this.filters()).filter((value) => value !== '').length;
    if (this.dateFrom() !== '') {
      count += 1;
    }
    if (this.dateTo() !== '') {
      count += 1;
    }
    if (this.valueMin() !== '') {
      count += 1;
    }
    if (this.valueMax() !== '') {
      count += 1;
    }
    return count;
  });
  protected readonly pageCount = computed(() => {
    const total = this.total();
    return total === 0 ? 1 : Math.ceil(total / this.pageSize());
  });
  protected readonly rangeLabel = computed(() => {
    const total = this.total();
    if (total === 0) {
      return '0 bien';
    }
    const start = this.pageIndex() * this.pageSize() + 1;
    const end = Math.min(total, start + this.pageSize() - 1);
    return `${start}–${end} sur ${total}`;
  });

  protected readonly status = (value: string) => statusLabel(ASSET_STATUS, value);
  protected readonly condition = (value: string) => statusLabel(ASSET_CONDITION, value);
  protected readonly placeTitle = (row: AssetListItem) =>
    `${row.emplacement.zone.nom} › ${row.emplacement.emplacement.nom}`;

  constructor() {
    void this.lookups.options('categories').then((options) => this.categories.set(options));
    void this.lookups.options('sites').then((options) => this.sites.set(options));
    void this.lookups.options('services').then((options) => this.services.set(options));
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

  protected selectValue(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  protected setFilter(key: string, value: string): void {
    this.filters.update((current) => ({ ...current, [key]: value }));
    this.pageIndex.set(0);
  }

  protected toggleWithoutBarcode(): void {
    this.setFilter('avecCodeBarre', this.withoutBarcode() ? '' : 'false');
  }

  protected setDate(target: 'from' | 'to', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    (target === 'from' ? this.dateFrom : this.dateTo).set(value);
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
    this.dateFrom.set('');
    this.dateTo.set('');
    this.valueMin.set('');
    this.valueMax.set('');
    this.pageIndex.set(0);
    // Un `?statut=` encore dans l'adresse le remettrait aussitôt.
    void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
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

  protected openImport(): void {
    this.closeMenu();
    const ref = this.dialog.open<AssetImportDialog, void, number>(AssetImportDialog, {
      width: '520px',
      maxWidth: 'calc(100vw - 24px)',
      autoFocus: 'dialog',
      panelClass: 'asset-import-dialog',
    });
    void firstValueFrom(ref.afterClosed()).then((created) => {
      if (created === undefined) {
        return;
      }
      this.notifier.success(`${created} bien${created > 1 ? 's' : ''} importé${created > 1 ? 's' : ''}.`);
      this.list.reload();
    });
  }

  protected open(row: AssetListItem): void {
    this.closeMenu();
    const ref = this.dialog.open<AssetDetailPage, AssetSheetData, boolean>(AssetDetailPage, {
      data: { id: row.id },
      width: '1040px',
      maxWidth: 'calc(100vw - 16px)',
      height: 'calc(100dvh - 28px)',
      maxHeight: 'calc(100dvh - 28px)',
      position: { top: '8px' },
      autoFocus: 'dialog',
      panelClass: 'asset-sheet-dialog',
    });
    void firstValueFrom(ref.afterClosed()).then((changed) => {
      if (changed) {
        this.list.reload();
      }
    });
  }

  protected canEdit(row: AssetListItem): boolean {
    return this.session.has('biens:update') && !isTerminalStatus(row.statut);
  }

  protected canRemove(row: AssetListItem): boolean {
    return this.canDelete() && row.codeBarreActif === null;
  }

  protected toggleMenu(row: AssetListItem, event: MouseEvent): void {
    event.stopPropagation();
    if (this.menu()?.id === row.id) {
      this.menu.set(null);
      return;
    }
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const width = 196;
    const height = 120;
    const left = Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8);
    const below = rect.bottom + 4;
    const top = below + height > window.innerHeight - 8 ? Math.max(8, rect.top - height - 4) : below;
    this.menu.set({ id: row.id, top, left });
  }

  protected closeMenu(): void {
    this.menu.set(null);
  }

  @HostListener('document:click')
  protected closeMenuFromOutside(): void {
    this.menu.set(null);
  }

  @HostListener('document:keydown.escape')
  protected closeMenuFromKeyboard(): void {
    this.menu.set(null);
  }

  protected async remove(row: AssetListItem): Promise<void> {
    this.closeMenu();
    const done = await this.confirmer.ask({
      title: 'Supprimer ce bien ?',
      message: `${row.codeBien} — ${row.designation} sera retiré de la liste. La suppression reste refusée s’il a un document, un inventaire, un transfert ou un bien rattaché.`,
      confirmLabel: 'Supprimer',
      danger: true,
      action: () => firstValueFrom(this.api.delete(`/biens/${row.id}`)),
    });
    if (done) {
      this.notifier.success(`${row.codeBien} supprimé.`);
      this.list.reload();
    }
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
