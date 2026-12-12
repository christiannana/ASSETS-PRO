import { NgOptimizedImage } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormField, email, form, required } from '@angular/forms/signals';
import { toApiError } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { Icon } from '../../core/ui/icon';

@Component({
  selector: 'app-login-page',
  imports: [RouterLink, FormField, Icon, NgOptimizedImage],
  templateUrl: './login-page.html',
  styleUrl: './login-page.css',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);

  protected readonly erreur = signal('');
  protected readonly pending = signal(false);
  protected readonly credentials = signal({ email: '', motDePasse: '' });
  protected readonly loginForm = form(this.credentials, (path) => {
    required(path.email, { message: "L'adresse e-mail est requise." });
    email(path.email, { message: 'Adresse e-mail invalide.' });
    required(path.motDePasse, { message: 'Le mot de passe est requis.' });
  });
  protected readonly passwordVisible = signal(false);
  protected readonly capsLock = signal(false);

  protected togglePassword(): void {
    this.passwordVisible.update((value) => !value);
  }

  protected trackCapsLock(event: KeyboardEvent | null): void {
    this.capsLock.set(event?.getModifierState?.('CapsLock') ?? false);
  }

  protected emailInvalid(): boolean {
    const field = this.loginForm.email();
    return field.touched() && field.invalid();
  }

  protected passwordInvalid(): boolean {
    const field = this.loginForm.motDePasse();
    return field.touched() && field.invalid();
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.loginForm().invalid() || this.pending()) {
      return;
    }
    this.pending.set(true);
    this.erreur.set('');
    const { email: address, motDePasse } = this.credentials();
    try {
      await this.auth.login(
        address,
        motDePasse,
        this.route.snapshot.queryParamMap.get('returnUrl'),
      );
    } catch (error) {
      this.erreur.set(toApiError(error).message);
    } finally {
      this.credentials.update((current) => ({ ...current, motDePasse: '' }));
      this.pending.set(false);
    }
  }

  protected firstError(field: 'email' | 'motDePasse'): string {
    return this.loginForm[field]().errors()[0]?.message ?? '';
  }
}
