import { Component, signal } from '@angular/core';
import { form, required } from '@angular/forms/signals';
import { Zone } from '../../../core/api/models/referentials';
import { DrawerForm } from '../../../core/ui/drawer-form';
import { SelectField, TextField } from '../../../core/ui/form-fields';
import { REFERENCE_CODE, codeRules, injectDrawer, normalizeCode, requiredText } from '../shared/form-utils';
import { lookupOptions } from '../shared/lookup-options';

@Component({
  selector: 'app-zone-form',
  imports: [DrawerForm, TextField, SelectField],
  template: `
    <app-drawer-form
      [title]="ctx.item ? 'Modifier la zone ' + ctx.item.code : 'Nouvelle zone'"
      [valid]="zoneForm().valid()"
      [saving]="ctx.saving()"
      [error]="ctx.error()"
      (save)="save()"
      (cancel)="ctx.cancel()"
    >
      <app-select-field [field]="zoneForm.siteId" label="Site" [options]="sites()" />
      <app-text-field [field]="zoneForm.code" label="Code" hint="Unique dans le site. Mis en majuscules." />
      <app-text-field [field]="zoneForm.nom" label="Nom" />
    </app-drawer-form>
  `,
})
export class ZoneForm {
  private readonly ctx = injectDrawer<Zone>();
  private readonly item = this.ctx.item;

  protected readonly model = signal({
    siteId: this.item?.siteId ?? '',
    code: this.item?.code ?? '',
    nom: this.item?.nom ?? '',
  });

  protected readonly zoneForm = form(this.model, (path) => {
    required(path.siteId, { message: 'Le site est requis.' });
    codeRules(path.code, REFERENCE_CODE);
    requiredText(path.nom, 'Le nom est requis.');
  });

  protected readonly sites = lookupOptions('sites', () => this.model().siteId);

  protected save(): void {
    const value = this.model();
    this.ctx.submit({
      siteId: value.siteId,
      code: normalizeCode(value.code),
      nom: value.nom.trim(),
    });
  }
}
