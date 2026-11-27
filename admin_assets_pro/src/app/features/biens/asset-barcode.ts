import { Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { Asset, IssuedBarcode } from '../../core/api/models/assets';
import { SessionStore } from '../../core/auth/session-store';
import { Confirmer } from '../../core/ui/confirm-dialog';
import { Icon } from '../../core/ui/icon';
import { isTerminalStatus } from '../../core/ui/labels';
import { Notifier } from '../../core/ui/notifier';

/**
 * Onglet « Code-barres ». L'API n'expose pas l'identifiant du code actif dans le détail du bien,
 * et l'image se demande par cet identifiant : on ne peut donc l'afficher qu'après avoir émis ou
 * remplacé le code depuis cet onglet (l'émission renvoie l'identifiant). Sinon, seule la valeur
 * est affichée.
 */
@Component({
  selector: 'app-asset-barcode',
  imports: [MatButton, Icon],
  templateUrl: './asset-barcode.html',
  styleUrl: './asset-barcode.css',
})
export class AssetBarcode {
  readonly asset = input.required<Asset>();
  /** Le code actif a changé : la fiche doit se recharger. */
  readonly changed = output<void>();

  private readonly api = inject(ApiClient);
  private readonly session = inject(SessionStore);
  private readonly notifier = inject(Notifier);
  private readonly confirmer = inject(Confirmer);

  protected readonly canIssue = computed(
    () => this.session.has('codes-barres:create') && !isTerminalStatus(this.asset().statut),
  );
  private readonly canRead = computed(() => this.session.has('codes-barres:read'));

  private readonly assetId = computed(() => this.asset().id);
  protected readonly active = computed(() => this.asset().codeBarreActif);
  protected readonly issued = signal<IssuedBarcode | null>(null);
  protected readonly imageUrl = signal<string | null>(null);
  protected readonly imageError = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.revoke());
    effect(() => {
      const issued = this.issued();
      untracked(() => void this.loadImage(issued));
    });
    // Un autre bien dans le même onglet : l'image du précédent n'a plus de sens.
    effect(() => {
      this.assetId();
      untracked(() => this.issued.set(null));
    });
  }

  private async loadImage(issued: IssuedBarcode | null): Promise<void> {
    this.revoke();
    this.imageError.set('');
    if (!issued || !this.canRead()) {
      return;
    }
    try {
      const blob = await firstValueFrom(this.api.getBlob(`/codes-barres/${issued.id}/image`, { format: 'png' }));
      if (this.issued()?.id === issued.id) {
        this.imageUrl.set(URL.createObjectURL(blob));
      }
    } catch (error) {
      this.imageError.set(toApiError(error).message);
    }
  }

  private revoke(): void {
    const url = this.imageUrl();
    if (url) {
      URL.revokeObjectURL(url);
      this.imageUrl.set(null);
    }
  }

  protected async issue(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.emit(false);
      this.notifier.success('Code-barres généré.');
    } catch (error) {
      this.error.set(toApiError(error).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async replace(): Promise<void> {
    const done = await this.confirmer.ask({
      title: 'Remplacer le code-barres ?',
      message:
        'L’ancien code sera désactivé : une étiquette déjà collée ne sera plus reconnue au scan. Un nouveau code est généré.',
      confirmLabel: 'Remplacer',
      danger: true,
      action: () => this.emit(true),
    });
    if (done) {
      this.notifier.success('Code-barres remplacé.');
    }
  }

  private async emit(replace: boolean): Promise<void> {
    const issued = await firstValueFrom(
      this.api.post<IssuedBarcode>(`/biens/${this.asset().id}/code-barre`, replace ? { remplacer: true } : {}),
    );
    this.issued.set(issued);
    this.changed.emit();
  }
}
