import { Component, signal } from '@angular/core';
import { form, required, validate } from '@angular/forms/signals';
import { Role } from '../../../core/api/models/admin';
import { DrawerForm } from '../../../core/ui/drawer-form';
import { TextField } from '../../../core/ui/form-fields';
import { blankToNull, injectDrawer, normalizeCode, requiredText } from '../../referentials/shared/form-utils';

/** Même règle que l'API (`ROLE_CODE_PATTERN`). */
export const ROLE_CODE = {
  pattern: /^[A-Z][A-Z0-9_]{1,49}$/,
  message: 'De 2 à 50 caractères : majuscules, chiffres et « _ », en commençant par une lettre.',
};

@Component({
  selector: 'app-role-form',
  imports: [DrawerForm, TextField],
  template: `
    <app-drawer-form
      [title]="ctx.item ? 'Modifier le rôle ' + ctx.item.code : 'Nouveau rôle'"
      [valid]="roleForm().valid()"
      [saving]="ctx.saving()"
      [error]="ctx.error()"
      (save)="save()"
      (cancel)="ctx.cancel()"
    >
      @if (ctx.item) {
        <p class="fixed">
          Code : <strong>{{ ctx.item.code }}</strong>
          <span>Le code ne peut pas être modifié : les permissions et les contrôles s’y réfèrent.</span>
        </p>
      } @else {
        <app-text-field
          [field]="roleForm.code"
          label="Code"
          hint="Définitif. Majuscules, chiffres et « _ » (ex. CHEF_ATELIER)."
        />
      }
      <app-text-field [field]="roleForm.libelle" label="Libellé" />
      <app-text-field [field]="roleForm.description" label="Description" [multiline]="true" hint="Facultatif." />
    </app-drawer-form>
  `,
  styles: `
    .fixed {
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin: 0;
      font-size: 14px;
    }
    .fixed span {
      color: #5b6b7c;
      font-size: 12px;
    }
  `,
})
export class RoleForm {
  protected readonly ctx = injectDrawer<Role>();
  private readonly item = this.ctx.item;

  protected readonly model = signal({
    code: this.item?.code ?? '',
    libelle: this.item?.libelle ?? '',
    description: this.item?.description ?? '',
  });

  protected readonly roleForm = form(this.model, (path) => {
    if (this.item === null) {
      required(path.code, { message: 'Le code est requis.' });
      validate(path.code, ({ value }) => {
        const code = normalizeCode(value());
        return code === '' || ROLE_CODE.pattern.test(code) ? null : { kind: 'pattern', message: ROLE_CODE.message };
      });
    }
    requiredText(path.libelle, 'Le libellé est requis.');
  });

  protected save(): void {
    const value = this.model();
    const common = { libelle: value.libelle.trim(), description: blankToNull(value.description) };
    this.ctx.submit(this.item === null ? { code: normalizeCode(value.code), ...common } : common);
  }
}
