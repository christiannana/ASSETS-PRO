import { Component, signal } from '@angular/core';
import { form, required } from '@angular/forms/signals';
import { Localisation } from '../../../core/api/models/referentials';
import { DrawerForm } from '../../../core/ui/drawer-form';
import { SelectField, TextField } from '../../../core/ui/form-fields';
import { LOCATION_TYPE, optionsOf } from '../../../core/ui/labels';
import { REFERENCE_CODE, codeRules, injectDrawer, normalizeCode, requiredText } from '../shared/form-utils';
import { lookupOptions } from '../shared/lookup-options';

@Component({
  selector: 'app-localisation-form',
  imports: [DrawerForm, TextField, SelectField],
  template: `
    <app-drawer-form
      [title]="ctx.item ? 'Modifier la localisation ' + ctx.item.code : 'Nouvelle localisation'"
      [valid]="locationForm().valid()"
      [saving]="ctx.saving()"
      [error]="ctx.error()"
      (save)="save()"
      (cancel)="ctx.cancel()"
    >
      <app-select-field [field]="locationForm.siteId" label="Site" [options]="sites()" />
      <app-text-field [field]="locationForm.code" label="Code" hint="Unique dans le site. Mis en majuscules." />
      <app-text-field [field]="locationForm.nom" label="Nom" />
      <app-select-field [field]="locationForm.type" label="Type" [options]="types" />
    </app-drawer-form>
  `,
})
export class LocalisationForm {
  protected readonly ctx = injectDrawer<Localisation>();
  private readonly item = this.ctx.item;

  protected readonly model = signal({
    siteId: this.item?.siteId ?? '',
    code: this.item?.code ?? '',
    nom: this.item?.nom ?? '',
    type: this.item?.type ?? 'BATIMENT',
  });

  protected readonly locationForm = form(this.model, (path) => {
    required(path.siteId, { message: 'Le site est requis.' });
    codeRules(path.code, REFERENCE_CODE);
    requiredText(path.nom, 'Le nom est requis.');
    required(path.type, { message: 'Le type est requis.' });
  });

  protected readonly types = optionsOf(LOCATION_TYPE);
  protected readonly sites = lookupOptions('sites', () => this.item?.siteId);

  protected save(): void {
    const value = this.model();
    this.ctx.submit({
      siteId: value.siteId,
      code: normalizeCode(value.code),
      nom: value.nom.trim(),
      type: value.type,
    });
  }
}
