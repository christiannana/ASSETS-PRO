import { Component, inject, signal } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormField, email, form, required } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatError, MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { AuthService } from '../../core/auth/auth.service';

const ACCEPTED = 'Si un compte correspond à cette adresse, un message a été envoyé.';

@Component({
  selector: 'app-forgot-password-page',
  imports: [NgOptimizedImage, RouterLink, FormField, MatButton, MatFormField, MatLabel, MatError, MatInput],
  templateUrl: './forgot-password-page.html',
  styleUrl: './auth-card.css',
})
export class ForgotPasswordPage {
  private readonly auth = inject(AuthService);

  protected readonly model = signal({ email: '' });
  protected readonly emailForm = form(this.model, (path) => {
    required(path.email, { message: "L'adresse e-mail est requise." });
    email(path.email, { message: 'Adresse e-mail invalide.' });
  });
  protected readonly message = signal('');
  protected readonly pending = signal(false);

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.emailForm().invalid() || this.pending()) {
      return;
    }
    this.pending.set(true);
    try {
      await this.auth.forgotPassword(this.model().email);
      this.message.set(ACCEPTED);
    } catch {
      this.message.set('Le service est indisponible. Réessayez dans un instant.');
    } finally {
      this.pending.set(false);
    }
  }

  protected firstError(): string {
    return this.emailForm.email().errors()[0]?.message ?? '';
  }
}
