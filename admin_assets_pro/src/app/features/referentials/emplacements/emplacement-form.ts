import { Component, effect, inject, resource, signal, untracked } from '@angular/core';
import { form, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../../core/api/api-client';
import { Emplacement, Zone } from '../../../core/api/models/referentials';
import { DrawerForm } from '../../../core/ui/drawer-form';
import { SelectField, TextField } from '../../../core/ui/form-fields';
import { PLACE_TYPE, optionsOf } from '../../../core/ui/labels';
import {
  REFERENCE_CODE,
  codeRules,
  injectDrawer,
  normalizeCode,
  numberOrNull,
  optionalNumber,
  requiredText,
} from '../shared/form-utils';
import { lookupOptions } from '../shared/lookup-options';

@Component({
  selector: 'app-emplacement-form',
  imports: [DrawerForm, TextField, SelectField],
  template: `
    <app-drawer-form
      [title]="ctx.item ? 'Modifier l\u2019emplacement ' + ctx.item.code : 'Nouvel emplacement'"
      [valid]="placeForm().valid()"
      [saving]="ctx.saving()"
      [error]="ctx.error()"
      (save)="save()"
      (cancel)="ctx.cancel()"
    >
      <app-select-field
        [field]="placeForm.localisationId"
        label="Localisation"
        [options]="localisations()"
        hint="Sert à filtrer les zones."
      />
      <app-select-field [field]="placeForm.zoneId" label="Zone" [options]="zones()" />
      <app-text-field [field]="placeForm.code" label="Code" hint="Unique dans la zone. Mis en majuscules." />
      <app-text-field [field]="placeForm.nom" label="Nom" />
      <app-select-field [field]="placeForm.type" label="Type" [options]="types" />
      <app-text-field [field]="placeForm.capacite" label="Capacité" inputmode="numeric" hint="Facultatif." />
    </app-drawer-form>
  `,
})
export class EmplacementForm {
  private readonly api = inject(ApiClient);
  protected readonly ctx = injectDrawer<Emplacement>();
  private readonly item = this.ctx.item;

  /** `localisationId` ne part pas à l'API : il filtre seulement la liste des zones. */
  protected readonly model = signal({
    localisationId: '',
    zoneId: this.item?.zoneId ?? '',
    code: this.item?.code ?? '',
    nom: this.item?.nom ?? '',
    type: this.item?.type ?? 'AUTRE',
    capacite: this.item?.capacite?.toString() ?? '',
  });

  protected readonly placeForm = form(this.model, (path) => {
    required(path.zoneId, { message: 'La zone est requise.' });
    codeRules(path.code, REFERENCE_CODE);
    requiredText(path.nom, 'Le nom est requis.');
    required(path.type, { message: 'Le type est requis.' });
    optionalNumber(path.capacite, { label: 'La capacité', min: 0, integer: true });
  });

  protected readonly types = optionsOf(PLACE_TYPE);
  protected readonly localisations = lookupOptions('localisations', () => this.model().localisationId);
  protected readonly zones = lookupOptions(
    'zones',
    () => this.item?.zoneId,
    () => ({ localisationId: this.model().localisationId || undefined }),
  );

  /** En modification, retrouve la localisation de la zone actuelle. */
  private readonly current = resource({
    params: () => this.item?.zoneId,
    loader: ({ params }) => firstValueFrom(this.api.get<Zone>(`/zones/${params}`)),
  });

  private lastLocalisation = '';

  constructor() {
    effect(() => {
      const found = this.current.value();
      if (found) {
        untracked(() => this.model.update((value) => ({ ...value, localisationId: found.localisationId })));
      }
    });
    // Changer de localisation vide la zone choisie, qui n'en fait plus partie.
    effect(() => {
      const localisationId = this.model().localisationId;
      untracked(() => {
        if (this.lastLocalisation !== '' && localisationId !== this.lastLocalisation) {
          this.model.update((value) => ({ ...value, zoneId: '' }));
        }
        this.lastLocalisation = localisationId;
      });
    });
  }

  protected save(): void {
    const value = this.model();
    this.ctx.submit({
      zoneId: value.zoneId,
      code: normalizeCode(value.code),
      nom: value.nom.trim(),
      type: value.type,
      capacite: numberOrNull(value.capacite),
    });
  }
}
