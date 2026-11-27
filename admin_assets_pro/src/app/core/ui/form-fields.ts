import { Component, computed, input, model, signal } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { FieldTree, FormField } from '@angular/forms/signals';
import { MatError, MatFormField, MatHint, MatLabel, MatSuffix } from '@angular/material/form-field';
import { MatDatepicker, MatDatepickerInput, MatDatepickerToggle } from '@angular/material/datepicker';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { Icon } from './icon';

export interface Option {
  value: string;
  label: string;
}

/** Premier message d'erreur d'un champ une fois touché, sinon chaîne vide. */
function visibleError(field: FieldTree<string> | FieldTree<boolean> | FieldTree<Date | null>): string {
  const state = field();
  return state.touched() && state.invalid() ? (state.errors()[0]?.message ?? 'Valeur invalide.') : '';
}

@Component({
  selector: 'app-text-field',
  imports: [FormField, MatFormField, MatLabel, MatHint, MatError, MatInput, MatSuffix, MatIconButton, Icon],
  template: `
    <mat-form-field appearance="outline" subscriptSizing="dynamic">
      <mat-label>{{ label() }}</mat-label>
      @if (multiline()) {
        <textarea matInput rows="3" [formField]="field()"></textarea>
      } @else {
        <input
          matInput
          autocomplete="off"
          [attr.inputmode]="inputmode()"
          [type]="inputType()"
          [formField]="field()"
        />
        @if (revealable()) {
          <button
            mat-icon-button
            matSuffix
            type="button"
            [attr.aria-label]="revealed() ? 'Masquer le mot de passe' : 'Afficher le mot de passe'"
            [attr.aria-pressed]="revealed()"
            (click)="revealed.set(!revealed())"
          >
            <app-icon [name]="revealed() ? 'visibility_off' : 'visibility'" />
          </button>
        }
      }
      @if (hint()) {
        <mat-hint>{{ hint() }}</mat-hint>
      }
      @if (error()) {
        <mat-error>{{ error() }}</mat-error>
      }
    </mat-form-field>
  `,
  styles: `
    :host {
      display: block;
    }
    mat-form-field {
      width: 100%;
    }
  `,
})
export class TextField {
  readonly field = input.required<FieldTree<string>>();
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly inputmode = input<string | null>(null);
  readonly type = input('text');
  readonly multiline = input(false);
  /** Champ de mot de passe : ajoute le bouton « afficher ». */
  readonly revealable = input(false);
  protected readonly revealed = signal(false);
  protected readonly inputType = computed(() => (this.revealable() && this.revealed() ? 'text' : this.type()));
  protected readonly error = computed(() => visibleError(this.field()));
}

@Component({
  selector: 'app-select-field',
  imports: [FormField, MatFormField, MatLabel, MatHint, MatError, MatSelect, MatOption],
  template: `
    <mat-form-field appearance="outline" subscriptSizing="dynamic">
      <mat-label>{{ label() }}</mat-label>
      <mat-select [formField]="field()">
        @if (emptyLabel()) {
          <mat-option value="">{{ emptyLabel() }}</mat-option>
        }
        @for (option of options(); track option.value) {
          <mat-option [value]="option.value">{{ option.label }}</mat-option>
        }
      </mat-select>
      @if (hint()) {
        <mat-hint>{{ hint() }}</mat-hint>
      }
      @if (error()) {
        <mat-error>{{ error() }}</mat-error>
      }
    </mat-form-field>
  `,
  styles: `
    :host {
      display: block;
    }
    mat-form-field {
      width: 100%;
    }
  `,
})
export class SelectField {
  readonly field = input.required<FieldTree<string>>();
  readonly label = input.required<string>();
  readonly options = input.required<readonly Option[]>();
  /** Libellé de l'option « aucune valeur ». Vide : le champ n'a pas d'option vide. */
  readonly emptyLabel = input('');
  readonly hint = input('');
  protected readonly error = computed(() => visibleError(this.field()));
}

@Component({
  selector: 'app-toggle-field',
  imports: [FormField, MatSlideToggle],
  template: `<mat-slide-toggle [formField]="field()">{{ label() }}</mat-slide-toggle>`,
  styles: `
    :host {
      display: block;
    }
  `,
})
export class ToggleField {
  readonly field = input.required<FieldTree<boolean>>();
  readonly label = input.required<string>();
}

/** Choix multiple relié à un signal ordinaire (pas à un champ de formulaire). */
@Component({
  selector: 'app-multi-select-field',
  imports: [MatFormField, MatLabel, MatHint, MatSelect, MatOption],
  template: `
    <mat-form-field appearance="outline" subscriptSizing="dynamic">
      <mat-label>{{ label() }}</mat-label>
      <mat-select multiple [value]="value()" (selectionChange)="value.set($event.value)">
        @for (option of options(); track option.value) {
          <mat-option [value]="option.value">{{ option.label }}</mat-option>
        }
      </mat-select>
      @if (hint()) {
        <mat-hint>{{ hint() }}</mat-hint>
      }
    </mat-form-field>
  `,
  styles: `
    :host {
      display: block;
    }
    mat-form-field {
      width: 100%;
    }
  `,
})
export class MultiSelectField {
  readonly value = model.required<string[]>();
  readonly label = input.required<string>();
  readonly options = input.required<readonly Option[]>();
  readonly hint = input('');
}

/** Date choisie dans un calendrier. La valeur est une Date locale ; voir toIsoDate pour l'API. */
@Component({
  selector: 'app-date-field',
  imports: [
    FormField,
    MatFormField,
    MatLabel,
    MatHint,
    MatError,
    MatSuffix,
    MatInput,
    MatDatepicker,
    MatDatepickerInput,
    MatDatepickerToggle,
  ],
  template: `
    <mat-form-field appearance="outline" subscriptSizing="dynamic">
      <mat-label>{{ label() }}</mat-label>
      <input matInput autocomplete="off" placeholder="jj/mm/aaaa" [matDatepicker]="picker" [formField]="field()" />
      <mat-datepicker-toggle matSuffix [for]="picker" />
      <mat-datepicker #picker />
      @if (hint()) {
        <mat-hint>{{ hint() }}</mat-hint>
      }
      @if (error()) {
        <mat-error>{{ error() }}</mat-error>
      }
    </mat-form-field>
  `,
  styles: `
    :host {
      display: block;
    }
    mat-form-field {
      width: 100%;
    }
  `,
})
export class DateField {
  readonly field = input.required<FieldTree<Date | null>>();
  readonly label = input.required<string>();
  readonly hint = input('');
  protected readonly error = computed(() => visibleError(this.field()));
}