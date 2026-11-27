import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../api/api-client';
import { AuthTokens, Me } from '../api/models/auth';
import { safeReturnUrl } from './guards';
import { SessionStore } from './session-store';
import { SiteContext } from './site-context';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiClient);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly site = inject(SiteContext);

  async login(email: string, motDePasse: string, returnUrl: string | null): Promise<void> {
    const tokens = await firstValueFrom(
      this.api.post<AuthTokens>('/auth/login', { email, motDePasse }),
    );
    this.session.applyTokens(tokens);
    this.site.reset();
    const me = await firstValueFrom(this.api.get<Me>('/auth/me'));
    this.session.setMe(me);
    if (this.session.mustChangePassword()) {
      await this.router.navigate(['/compte/mot-de-passe']);
      return;
    }
    await this.router.navigateByUrl(safeReturnUrl(returnUrl));
  }

  /**
   * Restaure le profil après un rechargement de page : seul le refresh token survit.
   * L'appel part sans jeton d'accès ; l'intercepteur renouvelle la session puis le rejoue.
   * Une API injoignable ne bloque pas le démarrage de l'application.
   */
  async restore(): Promise<void> {
    if (!this.session.refreshToken() || this.session.me()) {
      return;
    }
    try {
      const me = await firstValueFrom(this.api.get<Me>('/auth/me'));
      this.session.setMe(me);
    } catch {
      // Refresh refusé : l'intercepteur a déjà vidé la session. Autre erreur : on garde l'état.
    }
  }

  async logout(): Promise<void> {
    const refreshToken = this.session.refreshToken();
    try {
      if (refreshToken) {
        await firstValueFrom(this.api.post<void>('/auth/logout', { refreshToken }));
      }
    } catch {
      // The local session is cleared even when the API is unreachable.
    }
    this.session.clear();
    this.site.reset();
    await this.router.navigate(['/connexion']);
  }

  async changePassword(ancienMotDePasse: string, nouveauMotDePasse: string): Promise<string> {
    const response = await firstValueFrom(
      this.api.post<{ message: string }>('/auth/change-password', {
        ancienMotDePasse,
        nouveauMotDePasse,
      }),
    );
    const me = await firstValueFrom(this.api.get<Me>('/auth/me'));
    this.session.setMe(me);
    return response.message;
  }

  forgotPassword(email: string): Promise<{ message: string }> {
    return firstValueFrom(this.api.post<{ message: string }>('/auth/forgot-password', { email }));
  }

  resetPassword(token: string, nouveauMotDePasse: string): Promise<{ message: string }> {
    return firstValueFrom(
      this.api.post<{ message: string }>('/auth/reset-password', { token, nouveauMotDePasse }),
    );
  }
}
