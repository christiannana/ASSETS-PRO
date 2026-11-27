import { Injectable, computed, signal } from '@angular/core';
import { AuthTokens, Me } from '../api/models/auth';

const REFRESH_KEY = 'assets-pro.refresh';

@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly access = signal<string | null>(null);
  private readonly refresh = signal<string | null>(readRefreshToken());
  private readonly profile = signal<Me | null>(null);
  private readonly passwordChangeRequired = signal(false);

  readonly me = this.profile.asReadonly();
  readonly permissions = computed(() => new Set(this.profile()?.permissions ?? []));
  readonly mustChangePassword = computed(
    () => this.profile()?.doitChangerMdp ?? this.passwordChangeRequired(),
  );
  readonly authenticated = computed(() => this.access() !== null || this.refresh() !== null);

  accessToken(): string | null {
    return this.access();
  }

  refreshToken(): string | null {
    return this.refresh();
  }

  has(permission: string): boolean {
    return this.permissions().has(permission);
  }

  hasEvery(...required: string[]): boolean {
    return required.every((permission) => this.has(permission));
  }

  hasSome(...required: string[]): boolean {
    return required.some((permission) => this.has(permission));
  }

  applyTokens(tokens: AuthTokens): void {
    this.access.set(tokens.accessToken);
    this.refresh.set(tokens.refreshToken);
    this.passwordChangeRequired.set(tokens.doitChangerMdp);
    sessionStorage.setItem(REFRESH_KEY, tokens.refreshToken);
    const current = this.profile();
    if (current) {
      this.profile.set({ ...current, doitChangerMdp: tokens.doitChangerMdp });
    }
  }

  setMe(me: Me): void {
    this.profile.set(me);
    this.passwordChangeRequired.set(me.doitChangerMdp);
  }

  /** Drops the in-memory access token. The refresh token stays, so the next call can renew it. */
  clearAccessToken(): void {
    this.access.set(null);
  }

  clear(): void {
    this.access.set(null);
    this.refresh.set(null);
    this.profile.set(null);
    this.passwordChangeRequired.set(false);
    sessionStorage.removeItem(REFRESH_KEY);
  }
}

function readRefreshToken(): string | null {
  try {
    return sessionStorage.getItem(REFRESH_KEY);
  } catch {
    return null;
  }
}
