import { Component, inject, signal } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { Router } from '@angular/router';
import { FormField, form, required } from '@angular/forms/signals';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatError, MatFormField, MatLabel, MatSuffix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { toApiError } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { Icon } from '../../core/ui/icon';
import { passwordPolicyError } from './password-policy';

@Component({
  selector: 'app-change-password-page',
  imports: [
    NgOptimizedImage,
    FormField,
    MatButton,
    MatIconButton,
    MatFormField,
    MatLabel,
    MatError,
    MatSuffix,
    MatInput,
    Icon,
  ],
  templateUrl: './change-password-page.html',
  styleUrl: './auth-card.css',
})
export class ChangePasswordPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);

  protected readonly formModel = signal({
    ancienMotDePasse: '',
    nouveauMotDePasse: '',
    confirmation: '',
  });
  protected readonly passwordForm = form(this.formModel, (path) => {
    required(path.ancienMotDePasse, { message: "L'ancien mot de passe est requis." });
    required(path.nouveauMotDePasse, { message: 'Le nouveau mot de passe est requis.' });
    required(path.confirmation, { message: 'La confirmation est requise.' });
  });
  protected readonly visible = signal(false);
  protected readonly erreur = signal('');
  protected readonly pending = signal(false);

  protected toggle(): void {
    this.visible.update((value) => !value);
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.passwordForm().invalid() || this.pending()) {
      return;
    }
    const { ancienMotDePasse, nouveauMotDePasse, confirmation } = this.formModel();
    const policy = passwordPolicyError(nouveauMotDePasse);
    if (policy) {
      this.erreur.set(policy);
      return;
    }
    if (nouveauMotDePasse !== confirmation) {
      this.erreur.set('La confirmation ne correspond pas.');
      return;
    }
    this.pending.set(true);
    this.erreur.set('');
    try {
      const message = await this.auth.changePassword(ancienMotDePasse, nouveauMotDePasse);
      this.snack.open(message, undefined, {
        duration: 4000,
        horizontalPosition: 'end',
        verticalPosition: 'bottom',
      });
      await this.router.navigate(['/']);
    } catch (error) {
      this.erreur.set(toApiError(error).message);
    } finally {
      this.formModel.update((current) => ({
        ...current,
        ancienMotDePasse: '',
        nouveauMotDePasse: '',
        confirmation: '',
      }));
      this.pending.set(false);
    }
  }

  protected logout(): void {
    void this.auth.logout();
  }

  protected firstError(field: 'ancienMotDePasse' | 'nouveauMotDePasse' | 'confirmation'): string {
    return this.passwordForm[field]().errors()[0]?.message ?? '';
  }
}
