import { Component } from '@angular/core';
import { Setting } from '../../../core/api/models/admin';
import { YES_NO } from '../../../core/ui/labels';
import { tagCell, textCell } from '../../referentials/shared/cells';
import { ReferentialConfig } from '../../referentials/shared/referential-config';
import { ReferentialListPage } from '../../referentials/shared/referential-list-page';
import { SettingForm } from './setting-form';
import { summarize } from './setting-value';

export const SETTINGS_CONFIG: ReferentialConfig<Setting> = {
  path: '/parametres',
  resource: 'parametres',
  title: 'Paramètres',
  subtitle: 'Réglages de l\u2019application. La liste est fixée : on modifie une valeur, on n\u2019en ajoute pas.',
  singular: 'Paramètre',
  feminine: false,
  describe: (item) => `le paramètre ${item.cle}`,
  form: SettingForm,
  // Pas de `id` : la clé identifie le paramètre, et on le remplace avec PUT.
  idOf: (row) => row.cle,
  updateMethod: 'put',
  creatable: false,
  removable: false,
  filters: [],
  columns: [
    { key: 'cle', label: 'Clé', sort: 'cle', cell: (row) => ({ text: row.cle }) },
    { key: 'description', label: 'Description', cell: (row) => textCell(row.description) },
    { key: 'valeur', label: 'Valeur', cell: (row) => textCell(summarize(row)) },
    { key: 'modifiable', label: 'Modifiable', cell: (row) => tagCell(YES_NO, String(row.modifiable)) },
  ],
};

@Component({
  selector: 'app-settings-page',
  imports: [ReferentialListPage],
  template: `<app-referential-list [config]="config" />`,
  styleUrl: '../../referentials/shared/page-host.css',
})
export class SettingsPage {
  protected readonly config = SETTINGS_CONFIG;
}
