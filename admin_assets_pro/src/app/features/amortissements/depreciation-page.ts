import { Component, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatFormField, MatLabel, MatPrefix } from '@angular/material/form-field';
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
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { QueryValue } from '../../core/api/http-params';
import { LookupService } from '../../core/api/lookups';
import {
  CalculationResult,
  DepreciationGroup,
  DepreciationPage as DepreciationList,
  DepreciationRow,
  LockResult,
} from '../../core/api/models/depreciation';
import { SessionStore } from '../../core/auth/session-store';
import { Confirmer } from '../../core/ui/confirm-dialog';
import { formatDate } from '../../core/ui/date-format';
import { saveBlob } from '../../core/ui/download';
import { Icon } from '../../core/ui/icon';
import { DEPRECIATION_METHOD, statusLabel } from '../../core/ui/labels';
import { IntegerPipe, MoneyPipe } from '../../core/ui/number-format';
import { Notifier } from '../../core/ui/notifier';
import { PageHeader } from '../../core/ui/page-header';
import { StatusTag } from '../../core/ui/status-tag';
import { FilterSelect } from '../referentials/shared/filter-select';
import { FilterDef, FilterValues } from '../referentials/shared/referential-config';
import { DepreciationRunPanel } from './depreciation-run-panel';
import { calculationRequest, exerciceOptions, exportQuery, scopeText } from './depreciation-view';

const PAGE_SIZES = [20, 50, 100];
const SEARCH_DELAY_MS = 300;

const SORTS = [
  { value: 'codeBien', label: 'Code du bien' },
  { value: 'dotation', label: 'Dotation' },
  { value: 'cumulAmortissements', label: 'Cumul' },
  { value: 'valeurNetteComptable', label: 'Valeur nette comptable' },
];

interface Run {
  result: CalculationResult;
  scope: string;
}

/**
 * Amortissements d'un exercice : lecture, simulation, calcul et verrouillage. Aucun montant n'est
 * calculé ici : la liste, les totaux, les ventilations et les résultats viennent tels quels de l'API.
 */
@Component({
  selector: 'app-depreciation-page',
  imports: [
    RouterLink,
    MatButton,
    MatIconButton,
    MatFormField,
    MatLabel,
    MatPrefix,
    MatInput,
    MatSelect,
    MatOption,
    MatPaginator,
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
    DepreciationRunPanel,
    MoneyPipe,
    IntegerPipe,
  ],
  templateUrl: './depreciation-page.html',
  styleUrl: './depreciation-page.css',
})
export class DepreciationPage {
  private readonly api = inject(ApiClient);
  private readonly confirmer = inject(Confirmer);
  private readonly notifier = inject(Notifier);
  private readonly lookups = inject(LookupService);
  protected readonly session = inject(SessionStore);

  protected readonly columns = [
    'codeBien',
    'designation',
    'categorie',
    'site',
    'centreCout',
    'periode',
    'base',
    'dotation',
    'cumul',
    'vnc',
    'devise',
    'mode',
    'verrouille',
  ];
  protected readonly pageSizes = PAGE_SIZES;
  protected readonly sorts = SORTS;
  protected readonly exercices = exerciceOptions(new Date().getFullYear());

  protected readonly exercice = signal(new Date().getFullYear());
  protected readonly searchText = signal('');
  private readonly search = signal('');
  protected readonly filters = signal<FilterValues>({});
  protected readonly sortField = signal('codeBien');
  protected readonly sortDescending = signal(false);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(PAGE_SIZES[0]);
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly canCalculate = computed(() => this.session.has('amortissements:calculer'));
  protected readonly canLock = computed(() => this.session.has('amortissements:verrouiller'));
  protected readonly canExport = computed(() => this.session.has('import-export:exporter'));
  protected readonly canOpenAsset = computed(() => this.session.has('biens:read'));

  /** Un filtre dont la liste de choix est interdite à l'utilisateur serait vide : on ne le montre pas. */
  protected readonly filterDefs = computed<FilterDef[]>(() => {
    const defs: (FilterDef & { permission?: string })[] = [
      {
        key: 'siteId',
        label: 'Site',
        permission: 'sites:read',
        options: (_values, lookups) => lookups.options('sites'),
      },
      {
        key: 'categorieId',
        label: 'Catégorie',
        permission: 'categories-biens:read',
        options: (_values, lookups) => lookups.options('categories'),
      },
      {
        key: 'centreCoutId',
        label: 'Centre de coûts',
        permission: 'centres-couts:read',
        options: (_values, lookups) => lookups.options('centres-couts'),
      },
      {
        key: 'verrouille',
        label: 'Verrouillage',
        emptyLabel: 'Indifférent',
        options: [
          { value: 'true', label: 'Verrouillées' },
          { value: 'false', label: 'Non verrouillées' },
        ],
      },
    ];
    return defs
      .filter((def) => !def.permission || this.session.has(def.permission))
      .map(({ permission: _permission, ...def }) => def);
  });

  private readonly query = computed<Record<string, QueryValue>>(() => {
    const query: Record<string, QueryValue> = {
      exercice: this.exercice(),
      search: this.search(),
    };
    for (const [key, value] of Object.entries(this.filters())) {
      query[key] = value;
    }
    query['page'] = this.pageIndex() + 1;
    query['limit'] = this.pageSize();
    query['sort'] = `${this.sortField()}:${this.sortDescending() ? 'desc' : 'asc'}`;
    return query;
  });

  protected readonly list = resource({
    params: () => this.query(),
    loader: ({ params }) =>
      firstValueFrom(this.api.get<DepreciationList>('/amortissements', params)),
  });

  /** Garde les lignes précédentes pendant un rechargement : pas de clignotement du tableau. */
  protected readonly page = linkedSignal<
    DepreciationList | undefined,
    DepreciationList | undefined
  >({
    source: () => this.list.value(),
    computation: (value, previous) => value ?? previous?.value,
  });

  protected readonly rows = computed(() => this.page()?.data ?? []);
  protected readonly total = computed(() => this.page()?.meta.total ?? 0);
  protected readonly totals = computed(() => this.page()?.totaux ?? null);
  protected readonly errorLine = computed(() => {
    const error: unknown = this.list.error();
    return error ? toApiError(error).message : null;
  });
  protected readonly hasFilters = computed(
    () => this.search() !== '' || Object.values(this.filters()).some((value) => value !== ''),
  );

  private readonly lastRun = signal<Run | null>(null);
  /** Le résultat d'un calcul décrit un exercice ; il disparaît quand on en regarde un autre. */
  protected readonly run = computed(() => {
    const run = this.lastRun();
    return run && run.result.exercice === this.exercice() ? run : null;
  });
  private readonly lockedExercice = signal<number | null>(null);
  protected readonly isLocked = computed(() => this.lockedExercice() === this.exercice());
  protected readonly running = signal(false);
  protected readonly exporting = signal(false);

  protected readonly method = (value: string) => statusLabel(DEPRECIATION_METHOD, value).label;
  protected readonly date = formatDate;

  protected onExercice(value: number): void {
    this.exercice.set(value);
    this.pageIndex.set(0);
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
    this.pageIndex.set(0);
  }

  protected onPage(event: PageEvent): void {
    this.pageSize.set(event.pageSize);
    this.pageIndex.set(event.pageIndex);
  }

  protected reload(): void {
    this.list.reload();
  }

  protected closeRun(): void {
    this.lastRun.set(null);
  }

  protected centerLabel(row: DepreciationRow): string {
    return row.centreCout?.code ?? '';
  }

  protected groupLabel(group: DepreciationGroup): string {
    if (group.code && group.libelle) {
      return `${group.code} — ${group.libelle}`;
    }
    return group.libelle ?? group.code ?? '—';
  }

  /** Phrase qui décrit sur quoi portera (ou a porté) un calcul : l'exercice, le site, la catégorie. */
  private scope(): string {
    const filters = this.filters();
    return scopeText(
      this.exercice(),
      filters,
      this.lookups.labelOf('sites', filters['siteId']),
      this.lookups.labelOf('categories', filters['categorieId']),
    );
  }

  /** Simulation : lit et calcule, n'écrit rien. Pas de confirmation, puisqu'il n'y a rien à perdre. */
  protected async simulate(): Promise<void> {
    if (this.running()) {
      return;
    }
    this.running.set(true);
    try {
      const result = await firstValueFrom(
        this.api.post<CalculationResult>(
          '/amortissements/calculer',
          calculationRequest(this.exercice(), true, this.filters()),
        ),
      );
      this.lastRun.set({ result, scope: this.scope() });
    } catch (error) {
      this.notifier.error(toApiError(error).message);
    } finally {
      this.running.set(false);
    }
  }

  /** Calcul réel : confirme, écrit, puis recharge la liste. */
  protected async calculate(): Promise<void> {
    if (this.running()) {
      return;
    }
    const exercice = this.exercice();
    const scope = this.scope();
    const body = calculationRequest(exercice, false, this.filters());
    const outcome: { result: CalculationResult | null } = { result: null };
    this.running.set(true);
    try {
      const done = await this.confirmer.ask({
        title: `Calculer l’exercice ${exercice} ?`,
        message:
          `Le calcul porte sur ${scope}. Les lignes sont enregistrées : créées, modifiées, ou supprimées quand elles n’ont plus d’objet. ` +
          'Les lignes verrouillées ne changent pas. Les filtres centre de coûts, verrouillage et recherche ne s’appliquent pas au calcul.',
        confirmLabel: 'Calculer',
        action: async () => {
          try {
            outcome.result = await firstValueFrom(
              this.api.post<CalculationResult>('/amortissements/calculer', body),
            );
          } catch (error) {
            if (toApiError(error).code === 'EXERCICE_VERROUILLE') {
              this.lockedExercice.set(exercice);
            }
            throw error;
          }
        },
      });
      if (done && outcome.result) {
        this.lastRun.set({ result: outcome.result, scope });
        this.notifier.success(`Exercice ${exercice} calculé.`);
        this.list.reload();
      }
    } finally {
      this.running.set(false);
    }
  }

  /** Verrouillage de tout l'exercice : définitif, il n'existe pas de déverrouillage. */
  protected async lock(): Promise<void> {
    const exercice = this.exercice();
    const outcome: { result: LockResult | null } = { result: null };
    const done = await this.confirmer.ask({
      title: `Verrouiller l’exercice ${exercice} ?`,
      message:
        'Toutes les lignes de l’exercice deviennent définitives : elles ne seront plus recalculées ni supprimées. ' +
        'Le verrouillage porte sur tout l’exercice, quels que soient les filtres affichés. Il n’existe pas de déverrouillage.',
      confirmLabel: 'Verrouiller',
      danger: true,
      action: async () => {
        outcome.result = await firstValueFrom(
          this.api.post<LockResult>(`/amortissements/exercices/${exercice}/verrouiller`, {}),
        );
      },
    });
    if (done && outcome.result) {
      const locked = outcome.result;
      this.lockedExercice.set(exercice);
      this.notifier.success(
        `Exercice ${exercice} verrouillé : ${locked.verrouilles} ligne${locked.verrouilles > 1 ? 's' : ''} verrouillée${locked.verrouilles > 1 ? 's' : ''}` +
          (locked.dejaVerrouilles > 0
            ? `, ${locked.dejaVerrouilles} déjà verrouillée${locked.dejaVerrouilles > 1 ? 's' : ''}.`
            : '.'),
      );
      this.list.reload();
    }
  }

  /** Export Excel de l'exercice, avec les filtres que l'API accepte (elle ne connaît pas la recherche). */
  protected async exportSheet(): Promise<void> {
    if (this.exporting()) {
      return;
    }
    this.exporting.set(true);
    try {
      const exercice = this.exercice();
      const file = await firstValueFrom(
        this.api.getBlob(
          '/import-export/amortissements/exporter',
          exportQuery(exercice, this.filters()),
        ),
      );
      saveBlob(file, `amortissements-${exercice}.xlsx`);
    } catch (error) {
      this.notifier.error(toApiError(error).message);
    } finally {
      this.exporting.set(false);
    }
  }
}
