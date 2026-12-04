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
        <button class="btn btn-danger" type="button" [disabled]="saving()" (click)="cancel.emit()">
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
      display: block;
      height: 100%;
    }
    .frame {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 8px 8px 20px;
      border-bottom: 1px solid #e4eaf1;
    }
    h2 {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
    }
    .body {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 14px;
      min-height: 0;
      padding: 16px 20px;
      overflow: auto;
    }
    .error {
      padding: 8px 12px;
      border-radius: 6px;
      background: #fbe6ea;
      color: #a52640;
      font-size: 13px;
    }
    .error p {
      margin: 0;
    }
    .error p + p {
      margin-top: 4px;
    }
    footer {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      padding: 12px 20px;
      border-top: 1px solid #e4eaf1;
      background: #fff;
    }
    .icon,
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 8px;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
    }
    .icon {
      width: 32px;
      height: 32px;
      border: 0;
      background: transparent;
      color: #1b2430;
    }
    .btn {
      height: 32px;
      padding: 0 12px;
      border: 1px solid transparent;
      font-size: 13px;
    }
    .btn:disabled {
      opacity: 0.55;
      cursor: default;
    }
    .btn-primary {
      border-color: #0f6cbd;
      background: #0f6cbd;
      color: #fff;
    }
    .btn-danger {
      border-color: #c4314b;
      background: #c4314b;
      color: #fff;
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
