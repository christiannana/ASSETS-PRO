import { Component, signal } from '@angular/core';
import { email, form } from '@angular/forms/signals';
import { Fournisseur } from '../../../core/api/models/referentials';
import { DrawerForm } from '../../../core/ui/drawer-form';
import { TextField, ToggleField } from '../../../core/ui/form-fields';
import {
  REFERENCE_CODE,
  blankToNull,
  codeRules,
  injectDrawer,
  normalizeCode,
  requiredText,
} from '../shared/form-utils';

@Component({
  selector: 'app-fournisseur-form',
  imports: [DrawerForm, TextField, ToggleField],
  template: `
    <app-drawer-form
      [title]="ctx.item ? 'Modifier le fournisseur ' + ctx.item.code : 'Nouveau fournisseur'"
      [valid]="supplierForm().valid()"
      [saving]="ctx.saving()"
      [error]="ctx.error()"
      (save)="save()"
      (cancel)="ctx.cancel()"
    >
      <app-text-field [field]="supplierForm.code" label="Code" hint="Unique. Mis en majuscules." />
      <app-text-field [field]="supplierForm.raisonSociale" label="Raison sociale" />
      <app-text-field [field]="supplierForm.contactNom" label="Contact" hint="Facultatif." />
      <app-text-field [field]="supplierForm.telephone" label="Téléphone" type="tel" hint="Facultatif." />
      <app-text-field [field]="supplierForm.email" label="E-mail" type="email" hint="Facultatif." />
      <app-text-field [field]="supplierForm.adresse" label="Adresse" [multiline]="true" hint="Facultatif." />
      <app-toggle-field [field]="supplierForm.actif" label="Actif" />
    </app-drawer-form>
  `,
})
export class FournisseurForm {
  protected readonly ctx = injectDrawer<Fournisseur>();
  private readonly item = this.ctx.item;

  protected readonly model = signal({
    code: this.item?.code ?? '',
    raisonSociale: this.item?.raisonSociale ?? '',
    contactNom: this.item?.contactNom ?? '',
    telephone: this.item?.telephone ?? '',
    email: this.item?.email ?? '',
    adresse: this.item?.adresse ?? '',
    actif: this.item?.actif ?? true,
  });

  protected readonly supplierForm = form(this.model, (path) => {
    codeRules(path.code, REFERENCE_CODE);
    requiredText(path.raisonSociale, 'La raison sociale est requise.');
    email(path.email, { message: 'Adresse e-mail invalide.' });
  });

  protected save(): void {
    const value = this.model();
    this.ctx.submit({
      code: normalizeCode(value.code),
      raisonSociale: value.raisonSociale.trim(),
      contactNom: blankToNull(value.contactNom),
      telephone: blankToNull(value.telephone),
      email: blankToNull(value.email),
      adresse: blankToNull(value.adresse),
      actif: value.actif,
    });
  }
}
