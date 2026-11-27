import { Component, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { ImportJob, ImportMode } from '../../core/api/models/import-job';
import { SessionStore } from '../../core/auth/session-store';
import { Confirmer } from '../../core/ui/confirm-dialog';
import { saveBlob } from '../../core/ui/download';
import { Icon } from '../../core/ui/icon';
import { Notifier } from '../../core/ui/notifier';
import { PageHeader } from '../../core/ui/page-header';
import { ImportResultPanel } from './import-result-panel';
import { importFormData, isJobId, jobIdFromError } from './import-view';

/**
 * Import de biens : modèle Excel, dépôt d'un fichier, simulation ou exécution, lecture d'un job.
 * Les exports (biens, amortissements, transferts, inventaires) restent sur leurs écrans respectifs.
 */
@Component({
  selector: 'app-import-page',
  imports: [
    RouterLink,
    MatButton,
    MatCheckbox,
    MatFormField,
    MatLabel,
    MatHint,
    MatInput,
    MatRadioGroup,
    MatRadioButton,
    Icon,
    PageHeader,
    ImportResultPanel,
  ],
  templateUrl: './import-page.html',
  styleUrl: './import-page.css',
})
export class ImportPage {
  private readonly api = inject(ApiClient);
  private readonly confirmer = inject(Confirmer);
  private readonly notifier = inject(Notifier);
  protected readonly session = inject(SessionStore);

  protected readonly canImport = computed(() => this.session.has('import-export:importer'));
  protected readonly canExportOnly = computed(
    () => !this.canImport() && this.session.has('import-export:exporter'),
  );

  protected readonly file = signal<File | null>(null);
  protected readonly mode = signal<ImportMode>('SIMULATION');
  protected readonly partiel = signal(false);
  protected readonly genererCodesBarres = signal(true);
  protected readonly jobIdInput = signal('');
  protected readonly job = signal<ImportJob | null>(null);
  protected readonly formError = signal('');
  protected readonly busy = signal(false);
  protected readonly downloading = signal(false);

  protected onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const chosen = input.files?.[0] ?? null;
    this.file.set(chosen);
    this.formError.set('');
  }

  protected clearFile(input: HTMLInputElement): void {
    input.value = '';
    this.file.set(null);
  }

  protected async downloadTemplate(): Promise<void> {
    if (this.downloading()) {
      return;
    }
    this.downloading.set(true);
    try {
      const blob = await firstValueFrom(this.api.getBlob('/import-export/biens/modele'));
      saveBlob(blob, 'modele-import-biens.xlsx');
      this.notifier.success('Modèle téléchargé.');
    } catch (error) {
      this.notifier.error(toApiError(error).message);
    } finally {
      this.downloading.set(false);
    }
  }

  protected async launch(): Promise<void> {
    const chosen = this.file();
    if (!chosen || this.busy()) {
      return;
    }
    if (!chosen.name.toLowerCase().endsWith('.xlsx')) {
      this.formError.set('Le fichier doit être un classeur Excel (.xlsx).');
      return;
    }
    this.formError.set('');
    if (this.mode() === 'EXECUTION') {
      await this.confirmer.ask({
        title: 'Exécuter l’import ?',
        message: this.partiel()
          ? 'Les lignes valides seront créées. Les lignes en erreur seront rapportées, sans annuler le reste.'
          : 'Les biens seront créés. Une seule ligne en erreur annule tout l’import : aucun bien ne sera créé.',
        confirmLabel: 'Exécuter',
        action: () => this.runImport(chosen),
      });
      return;
    }
    try {
      await this.runImport(chosen);
    } catch {
      // Le message est déjà dans formError (et le job chargé s'il y a un jobId).
    }
  }

  protected async openJob(): Promise<void> {
    const id = this.jobIdInput().trim();
    if (!isJobId(id)) {
      this.formError.set('Indiquez l’identifiant UUID du job à ouvrir.');
      return;
    }
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.formError.set('');
    try {
      this.job.set(await firstValueFrom(this.api.get<ImportJob>(`/import-export/jobs/${id}`)));
    } catch (error) {
      this.formError.set(toApiError(error).message);
    } finally {
      this.busy.set(false);
    }
  }

  private async runImport(chosen: File): Promise<void> {
    this.busy.set(true);
    this.formError.set('');
    try {
      const body = importFormData(chosen, this.mode(), this.partiel(), this.genererCodesBarres());
      const result = await firstValueFrom(
        this.api.postForm<ImportJob>('/import-export/biens/importer', body),
      );
      this.job.set(result);
      this.jobIdInput.set(result.id);
      if (result.mode === 'SIMULATION') {
        this.notifier.success('Simulation terminée : aucun bien n’a été créé.');
      } else if (result.statut === 'ECHEC') {
        this.notifier.error('Import en échec : aucun bien n’a été créé.');
      } else if (result.statut === 'PARTIEL') {
        this.notifier.success('Import partiel : les lignes valides ont été créées.');
      } else {
        this.notifier.success('Import terminé.');
      }
    } catch (error) {
      this.formError.set(toApiError(error).message);
      const jobId = jobIdFromError(error);
      if (jobId) {
        this.jobIdInput.set(jobId);
        try {
          this.job.set(
            await firstValueFrom(this.api.get<ImportJob>(`/import-export/jobs/${jobId}`)),
          );
        } catch {
          // Le message d'erreur du POST suffit.
        }
      }
      throw error;
    } finally {
      this.busy.set(false);
    }
  }
}
