import { Component, computed, inject, signal } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatIconButton } from '@angular/material/button';
import { MatTooltip } from '@angular/material/tooltip';
import { AuthService } from '../auth/auth.service';
import { SessionStore } from '../auth/session-store';
import { SiteContext } from '../auth/site-context';
import { Breadcrumb } from '../ui/breadcrumb';
import { Icon } from '../ui/icon';
import { NAVIGATION, visibleNavigation } from './navigation';
import { ScanBox } from './scan-box';

/** Valeur de l'option « tous mes sites » (une `mat-option` ne porte pas `null`). */
const ALL_SITES = '*';

@Component({
  selector: 'app-shell',
  imports: [
    NgOptimizedImage,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatIconButton,
    MatTooltip,
    Breadcrumb,
    Icon,
    ScanBox,
  ],
  templateUrl: './shell.html',
  styleUrl: './shell.css',
})
export class Shell {
  private readonly auth = inject(AuthService);
  protected readonly session = inject(SessionStore);
  protected readonly site = inject(SiteContext);
  protected readonly allSites = ALL_SITES;

  protected readonly groups = computed(() =>
    visibleNavigation(NAVIGATION, (permission) => this.session.has(permission)),
  );

  protected readonly fullName = computed(() => {
    const me = this.session.me();
    return me ? `${me.prenom} ${me.nom}`.trim() : '';
  });

  protected readonly initials = computed(() => {
    const me = this.session.me();
    return me ? `${me.prenom.charAt(0)}${me.nom.charAt(0)}`.toUpperCase() : '';
  });

  protected readonly mainRole = computed(() => this.session.me()?.roles[0]?.libelle ?? '');

  protected readonly collapsed = signal(false);
  protected readonly mobileOpen = signal(false);

  protected toggleCollapsed(): void {
    this.collapsed.update((value) => !value);
  }

  protected toggleMobile(): void {
    this.mobileOpen.update((value) => !value);
  }

  protected closeMobile(): void {
    this.mobileOpen.set(false);
  }

  protected selectSite(value: string): void {
    this.site.select(value === ALL_SITES ? null : value);
  }

  protected selectValue(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  protected logout(): void {
    void this.auth.logout();
  }
}
