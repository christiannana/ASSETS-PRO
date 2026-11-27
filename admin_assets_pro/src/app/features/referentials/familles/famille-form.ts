import { Component, signal } from '@angular/core';
import { form, required } from '@angular/forms/signals';
import { Famille } from '../../../core/api/models/referentials';
import { DrawerForm } from '../../../core/ui/drawer-form';
import { SelectField, TextField } from '../../../core/ui/form-fields';
import { ASSET_NATURE, optionsOf } from '../../../core/ui/labels';
import {
  REFERENCE_CODE,
  blankToNull,
  codeRules,
  injectDrawer,
  normalizeCode,
  requiredText,
} from '../shared/form-utils';

@Component({
  selector: 'app-famille-form',
  imports: [DrawerForm, TextField, SelectField],
  template: `
    <app-drawer-form
      [title]="ctx.item ? 'Modifier la famille ' + ctx.item.code : 'Nouvelle famille'"
      [valid]="familyForm().valid()"
      [saving]="ctx.saving()"
      [error]="ctx.error()"
      (save)="save()"
      (cancel)="ctx.cancel()"
    >
      <app-text-field [field]="familyForm.code" label="Code" hint="Unique. Mis en majuscules." />
      <app-text-field [field]="familyForm.libelle" label="Libellé" />
      <app-select-field [field]="familyForm.nature" label="Nature" [options]="natures" />
      <app-text-field [field]="familyForm.description" label="Description" [multiline]="true" hint="Facultatif." />
    </app-drawer-form>
  `,
})
export class FamilleForm {
  protected readonly ctx = injectDrawer<Famille>();
  private readonly item = this.ctx.item;

  protected readonly model = signal({
    code: this.item?.code ?? '',
    libelle: this.item?.libelle ?? '',
    nature: this.item?.nature ?? 'AUTRE',
    description: this.item?.description ?? '',
  });

  protected readonly familyForm = form(this.model, (path) => {
    codeRules(path.code, REFERENCE_CODE);
    requiredText(path.libelle, 'Le libellé est requis.');
    required(path.nature, { message: 'La nature est requise.' });
  });

  protected readonly natures = optionsOf(ASSET_NATURE);

  protected save(): void {
    const value = this.model();
    this.ctx.submit({
      code: normalizeCode(value.code),
      libelle: value.libelle.trim(),
      nature: value.nature,
      description: blankToNull(value.description),
    });
  }
}
