import {
  Component,
  HostListener,
  Injector,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  resource,
  signal,
  Type,
  untracked,
} from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../../core/api/api-client';
import { ApiError, toApiError } from '../../../core/api/api-error';
import { LookupService } from '../../../core/api/lookups';
import { Page } from '../../../core/api/models/page';
import { QueryValue } from '../../../core/api/http-params';
import { SessionStore } from '../../../core/auth/session-store';
import { SiteContext } from '../../../core/auth/site-context';
import { Confirmer } from '../../../core/ui/confirm-dialog';
import { Icon } from '../../../core/ui/icon';
import { Notifier } from '../../../core/ui/notifier';
import { StatusTag } from '../../../core/ui/status-tag';
import { FilterSelect } from './filter-select';
import {
  Actor,
  Cell,
  DRAWER_CONTEXT,
  DrawerAction,
  DrawerContext,
  DrawerMode,
  FilterValues,
  ReferentialConfig,
  RowCommand,
} from './referential-config';

const DEFAULT_DIALOG_WIDTH = 520;

const PAGE_SIZES = [20, 50, 100];
const SEARCH_DELAY_MS = 300;
const WIDE_COLUMNS = new Set(['nom', 'libelle', 'raisonSociale', 'email', 'adresse']);

/**
 * Motif unique de liste d'un référentiel : en-tête, filtres, tableau trié et paginé côté API,
 * actions de ligne, tiroir de création / modification, confirmation de suppression.
 * Chaque référentiel ne fournit que sa configuration et son formulaire.
 */
@Component({
  selector: 'app-referential-list',
  imports: [Icon, StatusTag, FilterSelect],
  templateUrl: './referential-list-page.html',
  styleUrl: './referential-list-page.css',
  host: {
    '[class.flows]': 'config().toCard != null',
  },
})
export class ReferentialListPage<T extends object> {
  readonly config = input.required<ReferentialConfig<T>>();

  private readonly api = inject(ApiClient);
  private readonly injector = inject(Injector);
  private readonly session = inject(SessionStore);
  private readonly site = inject(SiteContext);
  private readonly lookups = inject(LookupService);
  private readonly notifier = inject(Notifier);
  private readonly confirmer = inject(Confirmer);
  private readonly dialog = inject(MatDialog);

  protected readonly pageSizes = PAGE_SIZES;
  protected readonly searchText = signal('');
  private readonly search = signal('');
  protected readonly filters = signal<FilterValues>({});
  private readonly sort = signal<string | null>(null);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(PAGE_SIZES[0]);
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly menu = signal<{ id: string; top: number; left: number } | null>(null);

  private readonly query = computed<Record<string, QueryValue>>(() => {
    const query: Record<string, QueryValue> = {
      page: this.pageIndex() + 1,
      limit: this.pageSize(),
      sort: this.sort(),
      search: this.search(),
    };
    for (const [key, value] of Object.entries(this.filters())) {
      query[key] = value;
    }
    return query;
  });

  protected readonly list = resource({
    params: () => ({ config: this.config(), query: this.query() }),
    loader: ({ params }) =>
      firstValueFrom(this.api.get<Page<T>>(params.config.path, params.query)),
  });

  /** Garde les lignes précédentes pendant un rechargement : pas de clignotement du tableau. */
  protected readonly page = linkedSignal<Page<T> | undefined, Page<T> | undefined>({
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
  protected readonly canCreate = computed(() => this.config().creatable !== false && this.can('create'));
  protected readonly canUpdate = computed(() => this.can('update'));
  protected readonly canDelete = computed(() => this.config().removable !== false && this.can('delete'));

  protected readonly displayedColumns = computed(() => [
    ...this.config().columns.map((column) => column.key),
    ...(this.showActions() ? ['actions'] : []),
  ]);

  protected readonly rowActions = computed(() =>
    (this.config().actions ?? []).filter((action) => this.can(action.permission)),
  );

  protected readonly actor = computed<Actor>(() => ({ userId: this.session.me()?.id ?? null }));
  protected readonly canRestore = computed(() => this.config().restorable === true && this.can('restore'));
  private readonly commands = computed(() =>
    (this.config().commands ?? []).filter((command) => this.can(command.permission)),
  );

  protected readonly activeFilters = computed(() => {
    let count = this.search() !== '' ? 1 : 0;
    count += Object.values(this.filters()).filter((value) => value !== '').length;
    return count;
  });
  protected readonly pageCount = computed(() => {
    const total = this.total();
    return total === 0 ? 1 : Math.ceil(total / this.pageSize());
  });
  protected readonly rangeLabel = computed(() => {
    const total = this.total();
    if (total === 0) {
      return '0 élément';
    }
    const start = this.pageIndex() * this.pageSize() + 1;
    const end = Math.min(total, start + this.pageSize() - 1);
    return `${start}–${end} sur ${total}`;
  });

  private readonly showActions = computed(
    () =>
      this.canUpdate() ||
      this.canDelete() ||
      this.canRestore() ||
      this.commands().length > 0 ||
      this.rowActions().length > 0 ||
      this.config().viewable === true,
  );

  constructor() {
    // Le site choisi dans l'en-tête sert de filtre par défaut, sans interdire d'en changer.
    effect(() => {
      const siteId = this.site.siteId();
      if (untracked(() => this.config().siteFilter)) {
        untracked(() => {
          // Aucun changement réel (premier affichage sans site choisi) : pas de nouvelle requête.
          if ((this.filters()['siteId'] ?? '') === (siteId ?? '')) {
            return;
          }
          this.filters.update((current) => ({ ...current, siteId: siteId ?? '' }));
          this.pageIndex.set(0);
        });
      }
    });

    // Charge les libellés des parents affichés dans le tableau.
    effect(() => {
      const rows = this.rows();
      for (const parent of this.config().parents ?? []) {
        void this.lookups.ensure(
          parent.resource,
          rows.map((row) => parent.id(row)),
        );
      }
    });

    // Dernière ligne supprimée d'une page autre que la première : on revient en arrière.
    effect(() => {
      const value = this.list.value();
      if (value && value.data.length === 0 && value.meta.page > 1) {
        untracked(() => this.pageIndex.update((index) => Math.max(0, index - 1)));
      }
    });
  }

  protected readonly labelOf = (resource: Parameters<LookupService['labelOf']>[0], id: string | null | undefined): string =>
    this.lookups.labelOf(resource, id);

  protected can(action: string): boolean {
    return this.session.has(`${this.config().resource}:${action}`);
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
    this.filters.update((current) => {
      const next = { ...current, [key]: value };
      for (const def of this.config().filters) {
        if (def.resetOn?.includes(key)) {
          next[def.key] = '';
        }
      }
      return next;
    });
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
    this.pageIndex.set(0);
  }

  protected toggleSort(field: string | undefined): void {
    if (!field) {
      return;
    }
    const current = this.sort();
    const [active, direction] = current?.split(':') ?? [];
    if (active !== field) {
      this.sort.set(`${field}:asc`);
    } else if (direction === 'asc') {
      this.sort.set(`${field}:desc`);
    } else {
      this.sort.set(null);
    }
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

  protected isWide(key: string): boolean {
    return WIDE_COLUMNS.has(key);
  }

  protected sizedColumns(): boolean {
    return this.config().columns.some((column) => column.width != null);
  }

  protected cellTitle(cell: Cell): string | null {
    if ('tag' in cell) {
      return cell.tag.label;
    }
    return cell.muted ? null : cell.text;
  }

  protected trackId(row: T): string {
    return this.idOf(row);
  }

  protected readonly menuRow = computed(() => {
    const id = this.menu()?.id;
    return id ? this.rows().find((row) => this.trackId(row) === id) : undefined;
  });

  protected toggleMenu(row: T, event: MouseEvent): void {
    event.stopPropagation();
    const id = this.trackId(row);
    if (this.menu()?.id === id) {
      this.menu.set(null);
      return;
    }
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const width = 196;
    const height = 160;
    const left = Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8);
    const below = rect.bottom + 4;
    const top = below + height > window.innerHeight - 8 ? Math.max(8, rect.top - height - 4) : below;
    this.menu.set({ id, top, left });
  }

  protected closeMenu(): void {
    this.menu.set(null);
  }

  @HostListener('document:click')
  protected closeMenuFromOutside(): void {
    this.menu.set(null);
  }

  protected reload(): void {
    this.list.reload();
  }

  protected openCreate(): void {
    this.openDrawer(this.config().form, 'create', null);
  }

  protected openEdit(row: T): void {
    this.openDrawer(this.config().form, 'edit', row);
  }

  protected openView(row: T): void {
    this.openDrawer(this.config().form, 'view', row);
  }

  protected openAction(action: DrawerAction<T>, row: T): void {
    const editable = action.permission === 'update' || this.canUpdate();
    this.openDrawer(action.form, editable ? 'edit' : 'view', row, action.width);
  }

  protected isDeleted(row: T): boolean {
    return this.config().softDeleted?.(row) ?? false;
  }

  protected canDeleteRow(row: T): boolean {
    return this.canDelete() && (this.config().deletable?.(row, this.actor()) ?? true);
  }

  protected commandsFor(row: T): RowCommand<T>[] {
    return this.commands().filter((command) => command.visible?.(row, this.actor()) ?? true);
  }

  private idOf(row: T): string {
    const config = this.config();
    return config.idOf ? config.idOf(row) : String((row as { id?: unknown }).id ?? '');
  }

  protected async runCommand(command: RowCommand<T>, row: T): Promise<void> {
    const execute = () => command.run(this.api, row);
    const confirmation = command.confirm?.(row);
    if (confirmation) {
      if (await this.confirmer.ask({ ...confirmation, action: execute })) {
        this.notifier.success(command.success(row));
        this.list.reload();
      }
      return;
    }
    try {
      await execute();
      this.notifier.success(command.success(row));
      this.list.reload();
    } catch (failure) {
      this.notifier.error(toApiError(failure).message);
    }
  }

  protected async restore(row: T): Promise<void> {
    const config = this.config();
    try {
      await firstValueFrom(this.api.post<T>(`${config.path}/${this.idOf(row)}/restore`, {}));
      this.notifier.success(`${config.singular} ${config.feminine ? 'restaurée' : 'restauré'}`);
      this.list.reload();
    } catch (failure) {
      this.notifier.error(toApiError(failure).message);
    }
  }

  protected async remove(row: T): Promise<void> {
    const config = this.config();
    const done = await this.confirmer.ask({
      title: `Supprimer ${config.describe(row)} ?`,
      message: 'Cette action retire l\u2019élément des listes. Elle est refusée s\u2019il est encore utilisé.',
      confirmLabel: 'Supprimer',
      danger: true,
      action: () => firstValueFrom(this.api.delete<void>(`${config.path}/${this.idOf(row)}`)),
    });
    if (done) {
      this.notifier.success(`${config.singular} ${config.feminine ? 'supprimée' : 'supprimé'}`);
      this.list.reload();
    }
  }

  private openDrawer(form: Type<unknown>, mode: DrawerMode, item: T | null, width?: number): void {
    const saving = signal(false);
    const error = signal<ApiError | null>(null);
    const config = this.config();
    let dialogRef: MatDialogRef<unknown> | undefined;

    const run = async (action: () => Promise<unknown>, successMessage: string): Promise<void> => {
      saving.set(true);
      error.set(null);
      try {
        await action();
        this.notifier.success(successMessage);
        dialogRef?.close();
        this.list.reload();
      } catch (failure) {
        error.set(toApiError(failure));
      } finally {
        saving.set(false);
      }
    };

    const context: DrawerContext<T> = {
      mode,
      item,
      saving: saving.asReadonly(),
      error: error.asReadonly(),
      submit: (body) => {
        const created = item === null;
        const target = created ? config.path : `${config.path}/${this.idOf(item)}`;
        const request = created
          ? this.api.post<T>(target, body)
          : config.updateMethod === 'put'
            ? this.api.put<T>(target, body)
            : this.api.patch<T>(target, body);
        const verb = created ? (config.feminine ? 'créée' : 'créé') : config.feminine ? 'modifiée' : 'modifié';
        void run(() => firstValueFrom(request), `${config.singular} ${verb}`);
      },
      run: (action, successMessage) => void run(action, successMessage),
      cancel: () => dialogRef?.close(),
    };

    dialogRef = this.dialog.open(form, {
      width: `${Math.max(DEFAULT_DIALOG_WIDTH, width ?? config.drawerWidth ?? 0)}px`,
      maxWidth: 'calc(100vw - 16px)',
      maxHeight: 'calc(100vh - 16px)',
      panelClass: 'form-dialog',
      backdropClass: 'form-dialog-backdrop',
      autoFocus: 'first-tabbable',
      injector: Injector.create({
        providers: [{ provide: DRAWER_CONTEXT, useValue: context }],
        parent: this.injector,
      }),
    });
  }
}
