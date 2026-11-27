import { Component, computed, input, output } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { ImportJob } from '../../core/api/models/import-job';
import { formatDateTime } from '../../core/ui/date-format';
import { Icon } from '../../core/ui/icon';
import { IMPORT_MODE, IMPORT_STATUS, statusLabel } from '../../core/ui/labels';
import { IntegerPipe } from '../../core/ui/number-format';
import { StatusTag } from '../../core/ui/status-tag';
import { resultTitle } from './import-view';

/** Bandeau de résultat d'un job d'import : compteurs, mode, erreurs. */
@Component({
  selector: 'app-import-result-panel',
  imports: [MatIconButton, Icon, StatusTag, IntegerPipe],
  templateUrl: './import-result-panel.html',
  styleUrl: './import-result-panel.css',
})
export class ImportResultPanel {
  readonly job = input.required<ImportJob>();
  readonly closed = output<void>();

  protected readonly title = computed(() => resultTitle(this.job()));
  protected readonly simulation = computed(() => this.job().mode === 'SIMULATION');
  protected readonly status = computed(() => statusLabel(IMPORT_STATUS, this.job().statut));
  protected readonly mode = computed(() => statusLabel(IMPORT_MODE, this.job().mode));
  protected readonly createdAt = computed(() => formatDateTime(this.job().creeLe));
  protected readonly finishedAt = computed(() => formatDateTime(this.job().termineLe));
  protected readonly icon = computed(() => {
    if (this.simulation()) {
      return 'visibility';
    }
    return this.job().statut === 'ECHEC' ? 'error' : 'check_circle';
  });
}
