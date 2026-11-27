import { Component, signal } from '@angular/core';
import { disabled, form, validate } from '@angular/forms/signals';
import { Setting } from '../../../core/api/models/admin';
import { DrawerForm } from '../../../core/ui/drawer-form';
import { Option, SelectField, TextField, ToggleField } from '../../../core/ui/form-fields';
import { injectDrawer } from '../../referentials/shared/form-utils';
import { editorError, toApiValue, toEditorText } from './setting-value';

/** Paramètres dont l'API n'accepte qu'un petit nombre de valeurs : une liste vaut mieux qu'un texte libre. */
const CHOICES: Record<string, Option[]> = {
  amortissement_prorata: [
    { value: 'MOIS', label: 'MOIS — au mois entier' },
    { value: 'JOUR', label: 'JOUR — au jour près' },
  ],
};

@Component({
  selector: 'app-setting-form',
  imports: [DrawerForm, TextField, SelectField, ToggleField],
  template: `
    <app-drawer-form
      [title]="'Paramètre ' + (ctx.item?.cle ?? '')"
      [valid]="settingForm().valid()"
      [saving]="ctx.saving()"
      [error]="ctx.error()"
      [readonly]="!editable"
      (save)="save()"
      (cancel)="ctx.cancel()"
    >
      @if (ctx.item?.description; as description) {
        <p class="description">{{ description }}</p>
      }
      @if (!editable) {
        <p class="description">Ce paramètre n’est pas modifiable.</p>
      }
      @switch (kind) {
        @case ('BOOLEAN') {
          <app-toggle-field [field]="settingForm.flag" label="Activé" />
        }
        @case ('CHOICE') {
          <app-select-field [field]="settingForm.text" label="Valeur" [options]="choices" />
        }
        @case ('JSON') {
          <app-text-field
            class="code"
            [field]="settingForm.text"
            label="Valeur (JSON)"
            [multiline]="true"
            hint="Le format est vérifié par l’API."
          />
        }
        @case ('NUMBER') {
          <app-text-field [field]="settingForm.text" label="Valeur" inputmode="decimal" />
        }
        @default {
          <app-text-field [field]="settingForm.text" label="Valeur" />
        }
      }
    </app-drawer-form>
  `,
  styles: `
    .description {
      margin: 0;
      color: #5b6b7c;
      font-size: 13px;
    }
    .code {
      font-family: ui-monospace, Consolas, monospace;
    }
  `,
})
export class SettingForm {
  protected readonly ctx = injectDrawer<Setting>();
  private readonly item = this.ctx.item as Setting;
  protected readonly editable = this.item.modifiable && this.ctx.mode !== 'view';
  protected readonly choices = CHOICES[this.item.cle] ?? [];
  protected readonly kind = this.choices.length > 0 ? 'CHOICE' : this.item.type;

  protected readonly model = signal({
    text: toEditorText(this.item.type, this.item.valeur),
    flag: this.item.valeur === true,
  });

  protected readonly settingForm = form(this.model, (path) => {
    disabled(path.text, () => !this.editable);
    disabled(path.flag, () => !this.editable);
    validate(path.text, ({ value }) => {
      const message = editorError(this.item.type, value());
      return message ? { kind: 'value', message } : null;
    });
  });

  protected save(): void {
    const { text, flag } = this.model();
    this.ctx.submit({ valeur: toApiValue(this.item.type, text, flag) });
  }
}
