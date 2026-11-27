import { Component, inject, resource, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { form } from '@angular/forms/signals';
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../../core/api/api-client';
import { ArbreSite, Site } from '../../../core/api/models/referentials';
import { toApiError } from '../../../core/api/api-error';
import { DrawerForm } from '../../../core/ui/drawer-form';
import { TextField, ToggleField } from '../../../core/ui/form-fields';
import { LOCATION_TYPE, PLACE_TYPE } from '../../../core/ui/labels';
import {
  SITE_CODE,
  blankToNull,
  codeRules,
  injectDrawer,
  normalizeCode,
  numberOrNull,
  optionalNumber,
  requiredText,
} from '../shared/form-utils';

@Component({
  selector: 'app-site-form',
  imports: [NgTemplateOutlet, MatTab, MatTabGroup, DrawerForm, TextField, ToggleField],
  templateUrl: './site-form.html',
  styleUrl: './site-form.css',
})
export class SiteForm {
  private readonly api = inject(ApiClient);
  protected readonly ctx = injectDrawer<Site>();
  private readonly item = this.ctx.item;

  protected readonly model = signal({
    code: this.item?.code ?? '',
    nom: this.item?.nom ?? '',
    adresse: this.item?.adresse ?? '',
    ville: this.item?.ville ?? '',
    pays: this.item?.pays ?? '',
    latitude: this.item?.latitude?.toString() ?? '',
    longitude: this.item?.longitude?.toString() ?? '',
    actif: this.item?.actif ?? true,
  });

  protected readonly siteForm = form(this.model, (path) => {
    codeRules(path.code, SITE_CODE, 'Le code du site');
    requiredText(path.nom, 'Le nom est requis.');
    optionalNumber(path.latitude, { label: 'La latitude', min: -90, max: 90 });
    optionalNumber(path.longitude, { label: 'La longitude', min: -180, max: 180 });
  });

  protected readonly locationType = LOCATION_TYPE;
  protected readonly placeType = PLACE_TYPE;

  protected readonly tree = resource({
    params: () => this.item?.id,
    loader: ({ params }) => firstValueFrom(this.api.get<ArbreSite>(`/sites/${params}/arborescence`)),
  });

  protected readonly treeError = () => {
    const error: unknown = this.tree.error();
    return error ? toApiError(error).message : null;
  };

  protected title(): string {
    if (this.ctx.mode === 'create') {
      return 'Nouveau site';
    }
    return this.ctx.mode === 'view' ? `Site ${this.item?.code ?? ''}` : `Modifier le site ${this.item?.code ?? ''}`;
  }

  protected save(): void {
    const value = this.model();
    this.ctx.submit({
      code: normalizeCode(value.code),
      nom: value.nom.trim(),
      adresse: blankToNull(value.adresse),
      ville: blankToNull(value.ville),
      pays: blankToNull(value.pays),
      latitude: numberOrNull(value.latitude),
      longitude: numberOrNull(value.longitude),
      actif: value.actif,
    });
  }
}
