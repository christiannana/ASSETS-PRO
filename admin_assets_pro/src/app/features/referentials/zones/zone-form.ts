import { Component, effect, inject, resource, signal, untracked } from '@angular/core';
import { form, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../../core/api/api-client';
import { Localisation, Zone } from '../../../core/api/models/referentials';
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
      <app-select-field [field]="zoneForm.siteId" label="Site" [options]="sites()" hint="Sert à filtrer les localisations." />
      <app-select-field [field]="zoneForm.localisationId" label="Localisation" [options]="localisations()" />
      <app-text-field [field]="zoneForm.code" label="Code" hint="Unique dans la localisation. Mis en majuscules." />
      <app-text-field [field]="zoneForm.nom" label="Nom" />
    </app-drawer-form>
  `,
})
export class ZoneForm {
  private readonly api = inject(ApiClient);
  protected readonly ctx = injectDrawer<Zone>();
  private readonly item = this.ctx.item;

  /** `siteId` ne part pas à l'API : il filtre seulement la liste des localisations. */
  protected readonly model = signal({
    siteId: '',
    localisationId: this.item?.localisationId ?? '',
    code: this.item?.code ?? '',
    nom: this.item?.nom ?? '',
  });

  protected readonly zoneForm = form(this.model, (path) => {
    required(path.localisationId, { message: 'La localisation est requise.' });
    codeRules(path.code, REFERENCE_CODE);
    requiredText(path.nom, 'Le nom est requis.');
  });

  protected readonly sites = lookupOptions('sites', () => this.model().siteId);
  protected readonly localisations = lookupOptions(
    'localisations',
    () => this.item?.localisationId,
    () => ({ siteId: this.model().siteId || undefined }),
  );

  /** En modification, retrouve le site de la localisation actuelle. */
  private readonly current = resource({
    params: () => this.item?.localisationId,
    loader: ({ params }) => firstValueFrom(this.api.get<Localisation>(`/localisations/${params}`)),
  });

  private lastSite = '';

  constructor() {
    effect(() => {
      const found = this.current.value();
      if (found) {
        untracked(() => this.model.update((value) => ({ ...value, siteId: found.siteId })));
      }
    });
    // Changer de site vide la localisation choisie, qui n'appartient plus à ce site.
    effect(() => {
      const siteId = this.model().siteId;
      untracked(() => {
        if (this.lastSite !== '' && siteId !== this.lastSite) {
          this.model.update((value) => ({ ...value, localisationId: '' }));
        }
        this.lastSite = siteId;
      });
    });
  }

  protected save(): void {
    const value = this.model();
    this.ctx.submit({
      localisationId: value.localisationId,
      code: normalizeCode(value.code),
      nom: value.nom.trim(),
    });
  }
}
