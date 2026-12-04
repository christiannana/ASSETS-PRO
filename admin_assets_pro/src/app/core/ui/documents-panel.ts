import { Component, HostListener, computed, inject, input, resource, signal } from '@angular/core';
import { form } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../api/api-client';
import { toApiError } from '../api/api-error';
import { Setting } from '../api/models/admin';
import { AssetDocument } from '../api/models/assets';
import { SessionStore } from '../auth/session-store';
import { Confirmer } from './confirm-dialog';
import { formatDateTime } from './date-format';
import { saveBlob } from './download';
import { SelectField, TextField } from './form-fields';
import { Icon } from './icon';
import { DOCUMENT_TYPE, optionsOf, statusLabel } from './labels';
import { Notifier } from './notifier';
import { StatusTag } from './status-tag';

/** Types de fichiers acceptés par l'application (plan, phase 6). */
const ACCEPT = '.pdf,.jpg,.jpeg,.png,.docx,.xlsx';

/** `accept` ne filtre que le sélecteur : on revérifie l'extension (glisser-déposer, « tous les fichiers »). */
function hasAllowedExtension(name: string): boolean {
  const extension = name.slice(name.lastIndexOf('.')).toLowerCase();
  return ACCEPT.split(',').includes(extension);
}

const SIZE_UNITS = ['o', 'Ko', 'Mo', 'Go'];

export function formatSize(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < SIZE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const text = unit === 0 ? String(value) : value.toFixed(1).replace('.', ',');
  return `${text} ${SIZE_UNITS[unit]}`;
}

/**
 * Pièces jointes d'un bien ou d'un transfert : liste, ajout multipart, téléchargement, retrait du lien.
 * Les routes sont les mêmes des deux côtés : `<path>/documents` et `GET /documents/:id/download`.
 */
@Component({
  selector: 'app-documents-panel',
  imports: [Icon, StatusTag, SelectField, TextField],
  templateUrl: './documents-panel.html',
  styleUrl: './documents-panel.css',
})
export class DocumentsPanel {
  /** Ressource propriétaire, par exemple `/biens/b1` ou `/transferts/t1`. */
  readonly path = input.required<string>();
  /** Complément de phrase : « ce bien », « ce transfert ». */
  readonly subject = input('ce bien');
  /** Faux quand l'état du propriétaire interdit l'ajout (en plus de la permission). */
  readonly canAddHere = input(true);
  /** Faux quand l'état du propriétaire interdit le retrait (en plus de la permission). */
  readonly canRemoveHere = input(true);
  /** Phrase affichée à la place du formulaire d'ajout quand il est interdit. */
  readonly frozenNote = input('');

  private readonly api = inject(ApiClient);
  private readonly notifier = inject(Notifier);
  private readonly confirmer = inject(Confirmer);
  private readonly session = inject(SessionStore);

  protected readonly accept = ACCEPT;
  protected readonly typeOptions = optionsOf(DOCUMENT_TYPE);
  protected readonly canAdd = computed(
    () => this.session.has('documents:create') && this.canAddHere(),
  );
  protected readonly canDownload = computed(() => this.session.has('documents:read'));
  protected readonly canRemove = computed(
    () => this.session.has('documents:delete') && this.canRemoveHere(),
  );
  protected readonly showFrozenNote = computed(
    () => !this.canAddHere() && this.frozenNote() !== '',
  );

  protected readonly documents = resource({
    params: () => this.path(),
    loader: async ({ params }) =>
      (await firstValueFrom(this.api.get<{ data: AssetDocument[] }>(`${params}/documents`))).data,
  });
  protected readonly rows = computed(() => this.documents.value() ?? []);
  protected readonly errorLine = computed(() => {
    const error: unknown = this.documents.error();
    return error ? toApiError(error).message : null;
  });

  /** Taille maximale (Mo), lue dans le paramètre `taille_max_upload_mo` si le profil peut le lire. */
  protected readonly maxMegabytes = resource({
    params: () => (this.session.has('parametres:read') ? true : null),
    loader: async () => {
      try {
        const setting = await firstValueFrom(
          this.api.get<Setting>('/parametres/taille_max_upload_mo'),
        );
        const value = Number(setting.valeur);
        return Number.isFinite(value) && value > 0 ? value : null;
      } catch {
        return null;
      }
    },
  });

  protected readonly model = signal({ typeDocument: 'FACTURE', description: '' });
  protected readonly uploadForm = form(this.model);
  protected readonly file = signal<File | null>(null);
  protected readonly uploading = signal(false);
  protected readonly uploadError = signal('');
  protected readonly busyId = signal<string | null>(null);
  protected readonly menu = signal<{ id: string; top: number; left: number } | null>(null);

  protected toggleMenu(id: string, event: MouseEvent): void {
    event.stopPropagation();
    if (this.menu()?.id === id) {
      this.menu.set(null);
      return;
    }
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const width = 210;
    const height = 90;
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

  protected readonly type = (value: string) => statusLabel(DOCUMENT_TYPE, value);
  protected readonly size = formatSize;
  protected readonly date = formatDateTime;

  protected onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const chosen = input.files?.item(0) ?? null;
    this.uploadError.set('');
    if (chosen && !hasAllowedExtension(chosen.name)) {
      this.file.set(null);
      this.uploadError.set('Format non accepté : PDF, JPG, PNG, DOCX ou XLSX uniquement.');
      input.value = '';
      return;
    }
    const max = this.maxMegabytes.value();
    if (chosen && max !== null && max !== undefined && chosen.size > max * 1024 * 1024) {
      this.file.set(null);
      this.uploadError.set(
        `Ce fichier fait ${formatSize(chosen.size)} : la taille maximale est de ${max} Mo.`,
      );
      input.value = '';
      return;
    }
    this.file.set(chosen);
  }

  protected async upload(): Promise<void> {
    const chosen = this.file();
    if (!chosen || this.uploading()) {
      return;
    }
    this.uploading.set(true);
    this.uploadError.set('');
    const body = new FormData();
    body.append('fichier', chosen, chosen.name);
    body.append('typeDocument', this.model().typeDocument);
    const description = this.model().description.trim();
    if (description !== '') {
      body.append('description', description);
    }
    try {
      await firstValueFrom(this.api.postForm<unknown>(`${this.path()}/documents`, body));
      this.notifier.success('Document ajouté.');
      this.file.set(null);
      this.model.set({ typeDocument: this.model().typeDocument, description: '' });
      this.documents.reload();
    } catch (error) {
      this.uploadError.set(toApiError(error).message);
    } finally {
      this.uploading.set(false);
    }
  }

  protected async download(document: AssetDocument): Promise<void> {
    this.busyId.set(document.id);
    try {
      const blob = await firstValueFrom(this.api.getBlob(`/documents/${document.id}/download`));
      saveBlob(blob, document.nomOriginal);
    } catch (error) {
      this.notifier.error(toApiError(error).message);
    } finally {
      this.busyId.set(null);
    }
  }

  protected async remove(document: AssetDocument): Promise<void> {
    const done = await this.confirmer.ask({
      title: 'Retirer ce document ?',
      message: `« ${document.nomOriginal} » sera retiré de ${this.subject()}. Le fichier lui-même n’est pas détruit.`,
      confirmLabel: 'Retirer',
      danger: true,
      action: () => firstValueFrom(this.api.delete(`${this.path()}/documents/${document.id}`)),
    });
    if (done) {
      this.notifier.success('Document retiré.');
      this.documents.reload();
    }
  }
}
