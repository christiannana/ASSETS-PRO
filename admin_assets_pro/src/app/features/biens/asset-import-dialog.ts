import { Component, inject, signal } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { ImportJob, ImportRowError } from '../../core/api/models/import-job';
import { saveBlob } from '../../core/ui/download';
import { Icon } from '../../core/ui/icon';
import { importFormData } from '../imports/import-view';

const MAX_BYTES = 5 * 1024 * 1024;

@Component({
  selector: 'app-asset-import-dialog',
  imports: [Icon],
  templateUrl: './asset-import-dialog.html',
  styleUrl: './asset-import-dialog.css',
})
export class AssetImportDialog {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialogRef<AssetImportDialog, number>);

  protected readonly file = signal<File | null>(null);
  protected readonly dragging = signal(false);
  protected readonly busy = signal(false);
  protected readonly downloading = signal(false);
  protected readonly error = signal('');
  protected readonly rowErrors = signal<ImportRowError[]>([]);

  protected cancel(): void {
    if (!this.busy()) {
      this.dialog.close();
    }
  }

  protected onDrag(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected onLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    this.take(event.dataTransfer?.files?.[0] ?? null);
  }

  protected onPick(event: Event): void {
    this.take((event.target as HTMLInputElement).files?.[0] ?? null);
  }

  protected async downloadTemplate(): Promise<void> {
    if (this.downloading()) {
      return;
    }
    this.downloading.set(true);
    try {
      const blob = await firstValueFrom(this.api.getBlob('/import-export/biens/modele'));
      saveBlob(blob, 'modele-import-biens.xlsx');
    } catch (error) {
      this.error.set(toApiError(error).message);
    } finally {
      this.downloading.set(false);
    }
  }

  protected async submit(): Promise<void> {
    const chosen = this.file();
    if (!chosen || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.rowErrors.set([]);
    try {
      const job = await firstValueFrom(
        this.api.postForm<ImportJob>('/import-export/biens/importer', importFormData(chosen, 'EXECUTION', false, false)),
      );
      if (job.statut === 'TERMINE') {
        this.dialog.close(job.lignesOk);
        return;
      }
      const count = job.lignesErreur;
      this.error.set(
        count > 0
          ? `${count} ligne${count > 1 ? 's' : ''} en erreur. Aucun bien n’a été créé.`
          : 'L’import n’a pas abouti.',
      );
      this.rowErrors.set(job.rapportErreurs.slice(0, 8));
    } catch (error) {
      this.error.set(toApiError(error).message);
    } finally {
      this.busy.set(false);
    }
  }

  private take(file: File | null): void {
    this.rowErrors.set([]);
    if (!file) {
      return;
    }
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      this.file.set(null);
      this.error.set('Le fichier doit être un classeur Excel (.xlsx).');
      return;
    }
    if (file.size > MAX_BYTES) {
      this.file.set(null);
      this.error.set('Le fichier ne doit pas dépasser 5 Mo.');
      return;
    }
    this.error.set('');
    this.file.set(file);
  }
}
