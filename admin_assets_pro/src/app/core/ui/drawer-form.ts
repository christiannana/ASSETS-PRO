import { Component, computed, input, output } from '@angular/core';
import { ApiError } from '../api/api-error';
import { errorLines } from './api-messages';
import { Icon } from './icon';

/**
 * Cadre commun des tiroirs : titre, corps qui défile, erreur de l'API, pied fixe
 * (Annuler / Enregistrer). Enregistrer reste désactivé tant que le formulaire est invalide.
 */
@Component({
  selector: 'app-drawer-form',
  imports: [Icon],
  template: `
    <form class="frame" novalidate (submit)="onSubmit($event)">
      <header>
        <h2>{{ title() }}</h2>
        <button class="icon" type="button" aria-label="Fermer" (click)="cancel.emit()">
          <app-icon name="close" />
        </button>
      </header>
      <div class="body">
        @if (lines().length > 0) {
          <div class="error" role="alert">
            @for (line of lines(); track $index) {
              <p>{{ line }}</p>
            }
          </div>
        }
        <ng-content />
      </div>
      <footer>
        <button class="btn btn-quiet" type="button" [disabled]="saving()" (click)="cancel.emit()">
          {{ readonly() ? 'Fermer' : 'Annuler' }}
        </button>
        @if (!readonly()) {
          <button class="btn btn-primary" type="submit" [disabled]="!valid() || saving()">
            {{ saving() ? 'Enregistrement…' : saveLabel() }}
          </button>
        }
      </footer>
    </form>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-height: 0;
      max-height: calc(100vh - 16px);
    }
    .frame {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
    }
    header {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      height: 46px;
      padding: 0 8px 0 18px;
      background: linear-gradient(90deg, #1f4366 0%, #2d5a82 100%);
      color: #fff;
    }
    h2 {
      margin: 0;
      overflow: hidden;
      font-size: 14px;
      font-weight: 600;
      letter-spacing: 0.01em;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .body {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 12px;
      min-height: 0;
      padding: 16px 18px;
      overflow: auto;
    }
    .error {
      padding: 8px 12px;
      border: 1px solid #f1c3cc;
      border-radius: 8px;
      background: #fbe6ea;
      color: #a52640;
      font-size: 12px;
    }
    .error p {
      margin: 0;
    }
    .error p + p {
      margin-top: 4px;
    }
    footer {
      display: flex;
      flex: none;
      justify-content: flex-end;
      gap: 8px;
      padding: 10px 18px;
      border-top: 1px solid #e4eaf1;
      background: #f7f9fc;
    }
    .icon,
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 8px;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .icon {
      width: 30px;
      height: 30px;
      border: 0;
      background: transparent;
      color: #fff;
    }
    .icon:hover {
      background: rgba(255, 255, 255, 0.16);
    }
    .icon:focus-visible,
    .btn:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 1px;
    }
    .btn {
      height: 32px;
      padding: 0 16px;
      border: 1px solid transparent;
      font-size: 13px;
    }
    .btn:disabled {
      opacity: 0.55;
      cursor: default;
    }
    .btn-quiet {
      border-color: #cfd9e4;
      background: #fff;
      color: #1b2430;
    }
    .btn-quiet:hover:not(:disabled) {
      background: #eef2f6;
    }
    .btn-quiet:focus-visible {
      outline-color: #2d5a82;
    }
    .btn-primary {
      border-color: #2d5a82;
      background: #2d5a82;
      color: #fff;
    }
    .btn-primary:hover:not(:disabled) {
      background: #1f4366;
    }
    .btn-primary:focus-visible {
      outline-color: #2d5a82;
    }
    @media (max-width: 520px) {
      .body {
        padding: 14px;
      }
    }
  `,
})
export class DrawerForm {
  readonly title = input.required<string>();
  readonly valid = input(true);
  readonly saving = input(false);
  readonly error = input<ApiError | null>(null);
  readonly saveLabel = input('Enregistrer');
  readonly readonly = input(false);
  readonly save = output<void>();
  readonly cancel = output<void>();

  protected readonly lines = computed(() => {
    const error = this.error();
    return error ? errorLines(error) : [];
  });

  protected onSubmit(event: Event): void {
    event.preventDefault();
    if (this.valid() && !this.saving() && !this.readonly()) {
      this.save.emit();
    }
  }
}
