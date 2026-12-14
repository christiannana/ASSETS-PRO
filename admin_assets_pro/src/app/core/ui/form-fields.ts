import { Component, computed, input, model, signal } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { Icon } from './icon';

export interface Option {
  value: string;
  label: string;
}

const FIELD_STYLES = `
  :host { display: block; }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .field > span,
  .check span {
    color: #3d4d5c;
    font-size: 12px;
    font-weight: 600;
  }
  input,
  select,
  textarea {
    box-sizing: border-box;
    width: 100%;
    border: 1px solid #cfd9e4;
    border-radius: 8px;
    background-color: #eef2f6;
    color: #000;
    font: inherit;
    font-size: 14px;
    font-weight: 700;
    transition: border-color 0.15s ease, box-shadow 0.15s ease;
  }
  input:hover:not(:disabled):not(:focus),
  select:hover:not(:disabled):not(:focus),
  textarea:hover:not(:disabled):not(:focus) {
    border-color: #9db3c8;
  }
  input,
  select { height: 34px; padding: 0 10px; }
  textarea {
    min-height: 76px;
    padding: 8px 10px;
    resize: vertical;
    line-height: 1.4;
  }
  select {
    padding-right: 28px;
    appearance: none;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath fill='%235c6b7a' d='M1.4.6 6 5.2 10.6.6 12 2 6 8 0 2z'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 10px center;
  }
  select[multiple] {
    height: auto;
    min-height: 96px;
    padding: 6px;
    background-image: none;
  }
  input:focus,
  select:focus,
  textarea:focus {
    border-color: #2d5a82;
    background-color: #fff;
    outline: 3px solid rgba(45, 90, 130, 0.18);
    outline-offset: 0;
  }
  input:disabled,
  select:disabled,
  textarea:disabled {
    cursor: not-allowed;
    opacity: 0.72;
  }
  .hint,
  small {
    margin: 0;
    font-size: 11px;
    line-height: 1.3;
  }
  .hint { color: #6b7b8b; font-weight: 500; }
  small { color: #a52640; }
  .password { position: relative; }
  .password input { padding-right: 40px; }
  .reveal {
    position: absolute;
    top: 50%;
    right: 4px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #5c6b7a;
    transform: translateY(-50%);
    cursor: pointer;
  }
  .reveal app-icon { --icon-size: 18px; }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 34px;
    color: #1b2430;
    font-size: 13px;
    font-weight: 700;
  }
  .check input {
    width: 16px;
    height: 16px;
    padding: 0;
  }
`;

function visibleError(field: FieldTree<string> | FieldTree<boolean> | FieldTree<Date | null>): string {
  const state = field();
  return state.touched() && state.invalid() ? (state.errors()[0]?.message ?? 'Valeur invalide.') : '';
}

@Component({
  selector: 'app-text-field',
  imports: [FormField, Icon],
  template: `
    <label class="field">
      <span>{{ label() }}</span>
      @if (multiline()) {
        <textarea rows="3" autocomplete="off" [formField]="field()"></textarea>
      } @else if (revealable()) {
        <span class="password">
          <input autocomplete="off" [attr.inputmode]="inputmode()" [type]="inputType()" [formField]="field()" />
          <button
            class="reveal"
            type="button"
            [attr.aria-label]="revealed() ? 'Masquer le mot de passe' : 'Afficher le mot de passe'"
            [attr.aria-pressed]="revealed()"
            (click)="revealed.set(!revealed())"
          >
            <app-icon [name]="revealed() ? 'visibility_off' : 'visibility'" />
          </button>
        </span>
      } @else {
        <input autocomplete="off" [attr.inputmode]="inputmode()" [type]="inputType()" [formField]="field()" />
      }
      @if (hint()) {
        <p class="hint">{{ hint() }}</p>
      }
      @if (error()) {
        <small>{{ error() }}</small>
      }
    </label>
  `,
  styles: FIELD_STYLES,
})
export class TextField {
  readonly field = input.required<FieldTree<string>>();
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly inputmode = input<string | null>(null);
  readonly type = input('text');
  readonly multiline = input(false);
  readonly revealable = input(false);
  protected readonly revealed = signal(false);
  protected readonly inputType = computed(() => (this.revealable() && this.revealed() ? 'text' : this.type()));
  protected readonly error = computed(() => visibleError(this.field()));
}

@Component({
  selector: 'app-select-field',
  imports: [FormField],
  template: `
    <label class="field">
      <span>{{ label() }}</span>
      <select [formField]="field()">
        @if (emptyLabel()) {
          <option value="">{{ emptyLabel() }}</option>
        }
        @for (option of options(); track option.value) {
          <option [value]="option.value">{{ option.label }}</option>
        }
      </select>
      @if (hint()) {
        <p class="hint">{{ hint() }}</p>
      }
      @if (error()) {
        <small>{{ error() }}</small>
      }
    </label>
  `,
  styles: FIELD_STYLES,
})
export class SelectField {
  readonly field = input.required<FieldTree<string>>();
  readonly label = input.required<string>();
  readonly options = input.required<readonly Option[]>();
  readonly emptyLabel = input('');
  readonly hint = input('');
  protected readonly error = computed(() => visibleError(this.field()));
}

@Component({
  selector: 'app-toggle-field',
  imports: [FormField],
  template: `
    <label class="check">
      <input type="checkbox" [formField]="field()" />
      <span>{{ label() }}</span>
    </label>
  `,
  styles: FIELD_STYLES,
})
export class ToggleField {
  readonly field = input.required<FieldTree<boolean>>();
  readonly label = input.required<string>();
}

@Component({
  selector: 'app-multi-select-field',
  template: `
    <label class="field">
      <span>{{ label() }}</span>
      <select multiple [attr.aria-label]="label()" (change)="onChange($event)">
        @for (option of options(); track option.value) {
          <option [value]="option.value" [selected]="value().includes(option.value)">{{ option.label }}</option>
        }
      </select>
      @if (hint()) {
        <p class="hint">{{ hint() }}</p>
      }
    </label>
  `,
  styles: FIELD_STYLES,
})
export class MultiSelectField {
  readonly value = model.required<string[]>();
  readonly label = input.required<string>();
  readonly options = input.required<readonly Option[]>();
  readonly hint = input('');

  protected onChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.value.set(Array.from(select.selectedOptions).map((option) => option.value));
  }
}

@Component({
  selector: 'app-date-field',
  imports: [FormField],
  template: `
    <label class="field">
      <span>{{ label() }}</span>
      <input type="date" autocomplete="off" [formField]="field()" />
      @if (hint()) {
        <p class="hint">{{ hint() }}</p>
      }
      @if (error()) {
        <small>{{ error() }}</small>
      }
    </label>
  `,
  styles: FIELD_STYLES,
})
export class DateField {
  readonly field = input.required<FieldTree<Date | null>>();
  readonly label = input.required<string>();
  readonly hint = input('');
  protected readonly error = computed(() => visibleError(this.field()));
}
