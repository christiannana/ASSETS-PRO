import { Component, computed, signal } from '@angular/core';
import { form } from '@angular/forms/signals';
import { Service } from '../../../core/api/models/referentials';
import { DrawerForm } from '../../../core/ui/drawer-form';
import { SelectField, TextField, ToggleField } from '../../../core/ui/form-fields';
import { REFERENCE_CODE, codeRules, injectDrawer, normalizeCode, requiredText } from '../shared/form-utils';
import { lookupOptions } from '../shared/lookup-options';

@Component({
  selector: 'app-service-form',
  imports: [DrawerForm, TextField, SelectField, ToggleField],
  template: `
    <app-drawer-form
      [title]="ctx.item ? 'Modifier le service ' + ctx.item.code : 'Nouveau service'"
      [valid]="serviceForm().valid()"
      [saving]="ctx.saving()"
      [error]="ctx.error()"
      (save)="save()"
      (cancel)="ctx.cancel()"
    >
      <app-text-field [field]="serviceForm.code" label="Code" hint="Unique. Mis en majuscules." />
      <app-text-field [field]="serviceForm.nom" label="Nom" />
      <app-select-field
        [field]="serviceForm.parentId"
        label="Service parent"
        [options]="parents()"
        emptyLabel="Aucun (service de premier niveau)"
        hint="Un service ne peut pas devenir son propre descendant : l’API refuse un cycle."
      />
      <app-select-field
        [field]="serviceForm.siteId"
        label="Site"
        [options]="sites()"
        emptyLabel="Aucun site"
        hint="Facultatif."
      />
      <app-toggle-field [field]="serviceForm.actif" label="Actif" />
    </app-drawer-form>
  `,
})
export class ServiceForm {
  protected readonly ctx = injectDrawer<Service>();
  private readonly item = this.ctx.item;

  protected readonly model = signal({
    code: this.item?.code ?? '',
    nom: this.item?.nom ?? '',
    parentId: this.item?.parentId ?? '',
    siteId: this.item?.siteId ?? '',
    actif: this.item?.actif ?? true,
  });

  protected readonly serviceForm = form(this.model, (path) => {
    codeRules(path.code, REFERENCE_CODE);
    requiredText(path.nom, 'Le nom est requis.');
  });

  private readonly candidates = lookupOptions('services', () => this.item?.parentId);
  /** Un service ne peut pas être son propre parent ; les autres cycles sont refusés par l'API. */
  protected readonly parents = computed(() => this.candidates().filter((option) => option.value !== this.item?.id));
  protected readonly sites = lookupOptions('sites', () => this.item?.siteId);

  protected save(): void {
    const value = this.model();
    this.ctx.submit({
      code: normalizeCode(value.code),
      nom: value.nom.trim(),
      parentId: value.parentId === '' ? null : value.parentId,
      siteId: value.siteId === '' ? null : value.siteId,
      actif: value.actif,
    });
  }
}
