import { Component, computed, input, output, signal } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { CalculationResult } from '../../core/api/models/depreciation';
import { Icon } from '../../core/ui/icon';
import { CALCULATION_ACTION, IGNORE_REASON, statusLabel } from '../../core/ui/labels';
import { IntegerPipe, MoneyPipe } from '../../core/ui/number-format';
import { StatusTag } from '../../core/ui/status-tag';

/**
 * Résultat d'un calcul. Pour une simulation, un bandeau dit que rien n'a été enregistré.
 * Tous les chiffres viennent de l'API ; l'écran n'additionne rien.
 */
@Component({
  selector: 'app-depreciation-run-panel',
  imports: [MatButton, MatIconButton, Icon, StatusTag, IntegerPipe, MoneyPipe],
  templateUrl: './depreciation-run-panel.html',
  styleUrl: './depreciation-run-panel.css',
})
export class DepreciationRunPanel {
  readonly result = input.required<CalculationResult>();
  /** Phrase qui dit sur quoi a porté le calcul (exercice, site, catégorie). */
  readonly scope = input.required<string>();
  readonly closed = output<void>();

  protected readonly showIgnored = signal(false);
  protected readonly showLines = signal(false);

  protected readonly title = computed(() =>
    this.result().simulation ? 'Simulation : rien n’a été enregistré' : 'Calcul enregistré',
  );
  protected readonly action = (value: string) => statusLabel(CALCULATION_ACTION, value);
  protected readonly reason = (code: string) => IGNORE_REASON[code] ?? code;
}
