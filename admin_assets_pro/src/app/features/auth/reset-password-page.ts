import { Component, inject, signal } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormField, form, required } from '@angular/forms/signals';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatButton } from '@angular/material/button';
import { MatError, MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { toApiError } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { passwordPolicyError } from './password-policy';

@Component({
  selector: 'app-reset-password-page',
  imports: [NgOptimizedImage, RouterLink, FormField, MatButton, MatFormField, MatLabel, MatError, MatInput],
  templateUrl: './reset-password-page.html',
  styleUrl: './auth-card.css',
})
export class ResetPasswordPage {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);

  protected readonly model = signal({ nouveauMotDePasse: '', confirmation: '' });
  protected readonly passwordForm = form(this.model, (path) => {
    required(path.nouveauMotDePasse, { message: 'Le mot de passe est requis.' });
    required(path.confirmation, { message: 'La confirmation est requise.' });
  });
  protected readonly erreur = signal('');
  protected readonly pending = signal(false);
  private readonly token = this.route.snapshot.queryParamMap.get('token');

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.token) {
      this.erreur.set('Le lien de réinitialisation est incomplet.');
      return;
    }
    if (this.passwordForm().invalid() || this.pending()) {
      return;
    }
    const { nouveauMotDePasse, confirmation } = this.model();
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
      const response = await this.auth.resetPassword(this.token, nouveauMotDePasse);
      this.snack.open(response.message, undefined, {
        duration: 4000,
        horizontalPosition: 'end',
        verticalPosition: 'bottom',
      });
      await this.router.navigate(['/connexion']);
    } catch (error) {
      this.erreur.set(toApiError(error).message);
    } finally {
      this.model.set({ nouveauMotDePasse: '', confirmation: '' });
      this.pending.set(false);
    }
  }

  protected firstError(field: 'nouveauMotDePasse' | 'confirmation'): string {
    return this.passwordForm[field]().errors()[0]?.message ?? '';
  }
}
