import { Component, signal } from '@angular/core';
import { form } from '@angular/forms/signals';
import { CentreCout } from '../../../core/api/models/referentials';
import { DrawerForm } from '../../../core/ui/drawer-form';
import { TextField, ToggleField } from '../../../core/ui/form-fields';
import { REFERENCE_CODE, codeRules, injectDrawer, normalizeCode, requiredText } from '../shared/form-utils';

@Component({
  selector: 'app-centre-cout-form',
  imports: [DrawerForm, TextField, ToggleField],
  template: `
    <app-drawer-form
      [title]="ctx.item ? 'Modifier le centre de coûts ' + ctx.item.code : 'Nouveau centre de coûts'"
      [valid]="centreForm().valid()"
      [saving]="ctx.saving()"
      [error]="ctx.error()"
      (save)="save()"
      (cancel)="ctx.cancel()"
    >
      <app-text-field [field]="centreForm.code" label="Code" hint="Unique. Mis en majuscules." />
      <app-text-field [field]="centreForm.libelle" label="Libellé" />
      <app-toggle-field [field]="centreForm.actif" label="Actif" />
    </app-drawer-form>
  `,
})
export class CentreCoutForm {
  protected readonly ctx = injectDrawer<CentreCout>();
  private readonly item = this.ctx.item;

  protected readonly model = signal({
    code: this.item?.code ?? '',
    libelle: this.item?.libelle ?? '',
    actif: this.item?.actif ?? true,
  });

  protected readonly centreForm = form(this.model, (path) => {
    codeRules(path.code, REFERENCE_CODE);
    requiredText(path.libelle, 'Le libellé est requis.');
  });

  protected save(): void {
    const value = this.model();
    this.ctx.submit({ code: normalizeCode(value.code), libelle: value.libelle.trim(), actif: value.actif });
  }
}
