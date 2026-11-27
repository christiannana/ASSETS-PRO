import { Component, signal } from '@angular/core';
import { form, required, validate } from '@angular/forms/signals';
import { Categorie, DepreciationMethod } from '../../../core/api/models/referentials';
import { DrawerForm } from '../../../core/ui/drawer-form';
import { SelectField, TextField, ToggleField } from '../../../core/ui/form-fields';
import { DEPRECIATION_METHOD, optionsOf } from '../../../core/ui/labels';
import {
  PREFIX_CODE,
  REFERENCE_CODE,
  codeRules,
  injectDrawer,
  normalizeCode,
  numberOrNull,
  parseNumber,
  requiredText,
} from '../shared/form-utils';
import { lookupOptions } from '../shared/lookup-options';

@Component({
  selector: 'app-categorie-form',
  imports: [DrawerForm, TextField, SelectField, ToggleField],
  template: `
    <app-drawer-form
      [title]="ctx.item ? 'Modifier la catégorie ' + ctx.item.code : 'Nouvelle catégorie'"
      [valid]="categoryForm().valid()"
      [saving]="ctx.saving()"
      [error]="ctx.error()"
      (save)="save()"
      (cancel)="ctx.cancel()"
    >
      <app-select-field [field]="categoryForm.familleId" label="Famille" [options]="familles()" />
      <app-text-field [field]="categoryForm.code" label="Code" hint="Unique. Mis en majuscules." />
      <app-text-field [field]="categoryForm.libelle" label="Libellé" />
      <app-text-field
        [field]="categoryForm.prefixeCode"
        label="Préfixe des codes biens"
        hint="De 2 à 10 lettres ou chiffres. Sert à numéroter les biens de cette catégorie."
      />
      <app-toggle-field [field]="categoryForm.amortissable" label="Amortissable" />
      @if (model().amortissable) {
        <app-select-field [field]="categoryForm.mode" label="Mode d’amortissement" [options]="modes" />
        <app-text-field
          [field]="categoryForm.duree"
          label="Durée par défaut (mois)"
          inputmode="numeric"
          hint="Nombre de mois, supérieur à 0."
        />
        <app-text-field
          [field]="categoryForm.taux"
          label="Taux par défaut (%)"
          inputmode="decimal"
          hint="Entre 0 et 100."
        />
      }
    </app-drawer-form>
  `,
})
export class CategorieForm {
  protected readonly ctx = injectDrawer<Categorie>();
  private readonly item = this.ctx.item;

  protected readonly model = signal({
    familleId: this.item?.familleId ?? '',
    code: this.item?.code ?? '',
    libelle: this.item?.libelle ?? '',
    prefixeCode: this.item?.prefixeCode ?? '',
    amortissable: this.item?.amortissable ?? true,
    mode: this.item && this.item.modeAmortissementDefaut !== 'NON_AMORTISSABLE' ? this.item.modeAmortissementDefaut : 'LINEAIRE',
    duree: this.item?.dureeAmortissementDefautMois?.toString() ?? '',
    taux: this.item?.tauxDefaut?.toString() ?? '',
  });

  protected readonly categoryForm = form(this.model, (path) => {
    required(path.familleId, { message: 'La famille est requise.' });
    codeRules(path.code, REFERENCE_CODE);
    requiredText(path.libelle, 'Le libellé est requis.');
    codeRules(path.prefixeCode, PREFIX_CODE, 'Le préfixe');
    // Durée et taux ne comptent que pour une catégorie amortissable (même règle que l'API).
    validate(path.duree, ({ value, valueOf }) => {
      if (!valueOf(path.amortissable)) {
        return null;
      }
      const parsed = parseNumber(value());
      return parsed !== null && Number.isInteger(parsed) && parsed > 0
        ? null
        : { kind: 'duree', message: 'La durée doit être un nombre entier de mois supérieur à 0.' };
    });
    validate(path.taux, ({ value, valueOf }) => {
      if (!valueOf(path.amortissable)) {
        return null;
      }
      const parsed = parseNumber(value());
      return parsed !== null && parsed >= 0 && parsed <= 100
        ? null
        : { kind: 'taux', message: 'Le taux doit être un pourcentage compris entre 0 et 100.' };
    });
  });

  protected readonly modes = optionsOf(DEPRECIATION_METHOD).filter((option) => option.value !== 'NON_AMORTISSABLE');
  protected readonly familles = lookupOptions('familles', () => this.item?.familleId);

  protected save(): void {
    const value = this.model();
    const amortissable = value.amortissable;
    const mode: DepreciationMethod = amortissable ? (value.mode as DepreciationMethod) : 'NON_AMORTISSABLE';
    this.ctx.submit({
      familleId: value.familleId,
      code: normalizeCode(value.code),
      libelle: value.libelle.trim(),
      prefixeCode: normalizeCode(value.prefixeCode),
      amortissable,
      modeAmortissementDefaut: mode,
      dureeAmortissementDefautMois: amortissable ? numberOrNull(value.duree) : null,
      tauxDefaut: amortissable ? numberOrNull(value.taux) : null,
    });
  }
}
