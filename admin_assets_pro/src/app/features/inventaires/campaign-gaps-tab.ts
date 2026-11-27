import {
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  resource,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { QueryValue } from '../../core/api/http-params';
import {
  ApplyGapsResult,
  CampaignGapsPage,
  CampaignLine,
  CampaignStatus,
} from '../../core/api/models/inventories';
import { SessionStore } from '../../core/auth/session-store';
import { Confirmer } from '../../core/ui/confirm-dialog';
import { formatDateTime } from '../../core/ui/date-format';
import { Icon } from '../../core/ui/icon';
import { ASSET_CONDITION, IGNORED_GAP, LINE_STATUS, statusLabel } from '../../core/ui/labels';
import { Notifier } from '../../core/ui/notifier';
import { StatusTag } from '../../core/ui/status-tag';
import { FilterSelect } from '../referentials/shared/filter-select';
import { FilterDef, FilterValues } from '../referentials/shared/referential-config';
import { fullPlace, LinePhoto, lineCode, shortPlace } from './campaign-line-view';
import { canApplyLine, canTreatGaps, canValidateLine, GAP_STATUSES } from './campaign-rules';

const PAGE_SIZES = [20, 50, 100];

/**
 * Onglet « Écarts » : les lignes non conformes (non trouvé, déplacé, surplus, état différent).
 * On valide un écart, puis on applique la sélection ou tous les écarts validés ; le résultat de
 * l'API (`appliquees`, `sansEffet`, `ignorees`) reste affiché jusqu'à ce qu'on le ferme.
 */
@Component({
  selector: 'app-campaign-gaps-tab',
  imports: [MatButton, MatCheckbox, MatPaginator, Icon, StatusTag, FilterSelect, LinePhoto],
  templateUrl: './campaign-gaps-tab.html',
  styleUrl: './campaign-gaps-tab.css',
})
export class CampaignGapsTab {
  readonly campaignId = input.required<string>();
  readonly statut = input.required<CampaignStatus>();
  /** Émis après une validation ou une application : la fiche recharge ses chiffres. */
  readonly changed = output<void>();

  private readonly api = inject(ApiClient);
  private readonly session = inject(SessionStore);
  private readonly confirmer = inject(Confirmer);
  private readonly notifier = inject(Notifier);

  protected readonly pageSizes = PAGE_SIZES;
  protected readonly filterDefs: FilterDef[] = [
    {
      key: 'statut',
      label: 'Type d’écart',
      options: GAP_STATUSES.map((status) => ({
        value: status,
        label: statusLabel(LINE_STATUS, status).label,
      })),
    },
    {
      key: 'ecartValide',
      label: 'Validation',
      options: [
        { value: 'true', label: 'Validés' },
        { value: 'false', label: 'À valider' },
      ],
    },
  ];
  protected readonly filters = signal<FilterValues>({});
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(PAGE_SIZES[0]);

  private readonly query = computed<Record<string, QueryValue>>(() => ({
    statut: this.filters()['statut'] ?? '',
    ecartValide: this.filters()['ecartValide'] ?? '',
    page: this.pageIndex() + 1,
    limit: this.pageSize(),
  }));

  protected readonly list = resource({
    params: () => ({ id: this.campaignId(), query: this.query() }),
    loader: ({ params }) =>
      firstValueFrom(
        this.api.get<CampaignGapsPage>(`/campagnes-inventaire/${params.id}/ecarts`, params.query),
      ),
  });
  protected readonly page = linkedSignal<
    CampaignGapsPage | undefined,
    CampaignGapsPage | undefined
  >({
    source: () => this.list.value(),
    computation: (value, previous) => value ?? previous?.value,
  });
  protected readonly rows = computed(() => this.page()?.data ?? []);
  protected readonly total = computed(() => this.page()?.meta.total ?? 0);
  protected readonly summary = computed(() => this.page()?.resume);
  protected readonly errorLine = computed(() => {
    const error: unknown = this.list.error();
    return error ? toApiError(error).message : null;
  });
  protected readonly hasFilters = computed(() =>
    Object.values(this.filters()).some((value) => value !== ''),
  );

  protected readonly treatable = computed(() => canTreatGaps(this.statut()));
  protected readonly canValidate = computed(
    () => this.treatable() && this.session.has('campagnes-inventaire:valider-ecarts'),
  );
  protected readonly canApply = computed(
    () => this.treatable() && this.session.has('campagnes-inventaire:appliquer-ecarts'),
  );
  protected readonly canDownloadPhoto = computed(() => this.session.has('documents:read'));

  /** Écarts validés qui attendent encore leur application (toute la campagne, pas seulement la page). */
  protected readonly pendingApplication = computed(() => {
    const summary = this.summary();
    return summary ? Math.max(0, summary.valides - summary.appliques) : 0;
  });

  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly applicableOnPage = computed(() =>
    this.rows()
      .filter(canApplyLine)
      .map((line) => line.id),
  );
  protected readonly allSelected = computed(
    () =>
      this.applicableOnPage().length > 0 &&
      this.applicableOnPage().every((id) => this.selected().has(id)),
  );
  protected readonly someSelected = computed(
    () => !this.allSelected() && this.applicableOnPage().some((id) => this.selected().has(id)),
  );

  protected readonly busy = signal<string | null>(null);
  protected readonly result = signal<ApplyGapsResult | null>(null);
  protected readonly actionError = signal<string | null>(null);

  protected readonly status = (value: string) => statusLabel(LINE_STATUS, value);
  protected readonly condition = (value: string) => statusLabel(ASSET_CONDITION, value);
  protected readonly code = lineCode;
  protected readonly shortPlace = shortPlace;
  protected readonly fullPlace = fullPlace;
  protected readonly canApplyLine = canApplyLine;
  protected readonly canValidateLine = canValidateLine;
  protected readonly date = formatDateTime;
  protected readonly gapTypes = GAP_STATUSES;

  protected reasonOf(code: string): string {
    return IGNORED_GAP[code] ?? code;
  }

  protected setFilter(key: string, value: string): void {
    this.filters.update((current) => ({ ...current, [key]: value }));
    this.pageIndex.set(0);
  }

  protected clearFilters(): void {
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

  protected toggle(id: string, checked: boolean): void {
    this.selected.update((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  protected toggleAll(checked: boolean): void {
    this.selected.update((current) => {
      const next = new Set(current);
      for (const id of this.applicableOnPage()) {
        if (checked) {
          next.add(id);
        } else {
          next.delete(id);
        }
      }
      return next;
    });
  }

  protected async validate(line: CampaignLine): Promise<void> {
    this.busy.set(line.id);
    this.actionError.set(null);
    try {
      await firstValueFrom(
        this.api.post<CampaignLine>(
          `/campagnes-inventaire/${this.campaignId()}/ecarts/${line.id}/valider`,
          {},
        ),
      );
      this.notifier.success(`Écart de ${lineCode(line)} validé.`);
      this.list.reload();
      this.changed.emit();
    } catch (error) {
      this.actionError.set(toApiError(error).message);
    } finally {
      this.busy.set(null);
    }
  }

  protected async applySelection(): Promise<void> {
    const ids = [...this.selected()];
    if (ids.length === 0) {
      return;
    }
    await this.apply(
      `Appliquer ${ids.length} écart${ids.length > 1 ? 's' : ''} ?`,
      `Les ${ids.length} ligne${ids.length > 1 ? 's' : ''} sélectionnée${ids.length > 1 ? 's' : ''} sont appliquées : un bien déplacé change d’emplacement, un bien d’état différent change d’état. Un bien non trouvé ou un surplus est seulement clos. C’est définitif.`,
      { ligneIds: ids },
    );
  }

  protected async applyAll(): Promise<void> {
    const count = this.pendingApplication();
    await this.apply(
      'Appliquer tous les écarts validés ?',
      `${count} écart${count > 1 ? 's' : ''} validé${count > 1 ? 's' : ''} ${count > 1 ? 'sont appliqués' : 'est appliqué'} : un bien déplacé change d’emplacement, un bien d’état différent change d’état. Un bien non trouvé ou un surplus est seulement clos. C’est définitif.`,
      {},
    );
  }

  private async apply(
    title: string,
    message: string,
    body: Record<string, unknown>,
  ): Promise<void> {
    this.actionError.set(null);
    const done = await this.confirmer.ask({
      title,
      message,
      confirmLabel: 'Appliquer',
      action: async () => {
        const outcome = await firstValueFrom(
          this.api.post<ApplyGapsResult>(
            `/campagnes-inventaire/${this.campaignId()}/ecarts/appliquer`,
            body,
          ),
        );
        this.result.set(outcome);
      },
    });
    if (done) {
      this.selected.set(new Set());
      this.list.reload();
      this.changed.emit();
    }
  }

  protected closeResult(): void {
    this.result.set(null);
  }
}
