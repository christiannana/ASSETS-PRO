import { Injectable, computed, inject, signal } from '@angular/core';
import { SessionStore } from './session-store';

/**
 * Site de travail choisi dans l'en-tête. Il sert de filtre par défaut aux listes ;
 * l'API borne de toute façon les données au périmètre de l'utilisateur.
 */
@Injectable({ providedIn: 'root' })
export class SiteContext {
  private readonly session = inject(SessionStore);
  private readonly chosen = signal<string | null>(null);

  /** Sites de l'utilisateur. Vide lorsqu'il a accès à tous les sites. */
  readonly sites = computed(() => {
    const access = this.session.me()?.sitesAccessibles;
    return access && !access.tous ? access.sites : [];
  });

  readonly multiple = computed(() => this.sites().length > 1);

  /** Cas d'un seul site : affiché en texte, sans liste déroulante. */
  readonly single = computed(() => (this.sites().length === 1 ? this.sites()[0] : null));

  /** Identifiant à envoyer comme filtre `siteId`, ou null pour « tous mes sites ». */
  readonly siteId = computed(() => {
    const id = this.chosen();
    return id !== null && this.sites().some((site) => site.id === id) ? id : null;
  });

  select(siteId: string | null): void {
    this.chosen.set(siteId);
  }

  reset(): void {
    this.chosen.set(null);
  }
}
