import { Component, computed, inject, input, resource } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { ApiError, toApiError } from '../../core/api/api-error';
import { Asset, DepreciationPlan } from '../../core/api/models/assets';
import { formatDate } from '../../core/ui/date-format';
import { Icon } from '../../core/ui/icon';
import { DEPRECIATION_METHOD, PLAN_LINE_STATUS, statusLabel } from '../../core/ui/labels';
import { MoneyPipe } from '../../core/ui/number-format';
import { StatusTag } from '../../core/ui/status-tag';

type PlanOutcome =
  | { kind: 'plan'; plan: DepreciationPlan }
  | { kind: 'info'; message: string }
  | { kind: 'error'; message: string };

/** Codes 422 qui ne sont pas des pannes : le bien n'a simplement pas de plan à montrer. */
const NO_PLAN = new Set(['BIEN_NON_AMORTISSABLE', 'DONNEES_INCOMPLETES']);

/**
 * Onglet « Plan d'amortissement ». Il affiche les valeurs de l'API telles quelles, sans calcul
 * côté navigateur. La phase 9 pourra l'enrichir (enregistrement, verrouillage).
 */
@Component({
  selector: 'app-asset-plan',
  imports: [MatButton, Icon, StatusTag, MoneyPipe],
  templateUrl: './asset-plan.html',
  styleUrl: './asset-plan.css',
})
export class AssetPlan {
  readonly asset = input.required<Asset>();

  private readonly api = inject(ApiClient);

  protected readonly result = resource({
    params: () => this.asset().id,
    loader: async ({ params }): Promise<PlanOutcome> => {
      try {
        const plan = await firstValueFrom(this.api.get<DepreciationPlan>(`/biens/${params}/plan-amortissement`));
        return { kind: 'plan', plan };
      } catch (error) {
        const apiError: ApiError = toApiError(error);
        if (apiError.status === 422 && apiError.code !== null && NO_PLAN.has(apiError.code)) {
          return { kind: 'info', message: apiError.message };
        }
        return { kind: 'error', message: apiError.message };
      }
    },
  });

  protected readonly outcome = computed(() => this.result.value());
  protected readonly line = (value: string) => statusLabel(PLAN_LINE_STATUS, value);
  protected readonly mode = (value: string) => statusLabel(DEPRECIATION_METHOD, value).label;
  protected readonly date = formatDate;
}
