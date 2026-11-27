import { Component } from '@angular/core';
import { Famille } from '../../../core/api/models/referentials';
import { ASSET_NATURE, optionsOf } from '../../../core/ui/labels';
import { tagCell } from '../shared/cells';
import { ReferentialConfig } from '../shared/referential-config';
import { ReferentialListPage } from '../shared/referential-list-page';
import { FamilleForm } from './famille-form';

export const FAMILLES_CONFIG: ReferentialConfig<Famille> = {
  path: '/familles-biens',
  resource: 'familles-biens',
  title: 'Familles de biens',
  subtitle: 'Grands regroupements de biens, selon leur nature.',
  singular: 'Famille',
  feminine: true,
  describe: (item) => `la famille ${item.code}`,
  form: FamilleForm,
  filters: [{ key: 'nature', label: 'Nature', options: optionsOf(ASSET_NATURE) }],
  columns: [
    { key: 'code', label: 'Code', sort: 'code', cell: (row) => ({ text: row.code }) },
    { key: 'libelle', label: 'Libellé', sort: 'libelle', cell: (row) => ({ text: row.libelle }) },
    { key: 'nature', label: 'Nature', sort: 'nature', cell: (row) => tagCell(ASSET_NATURE, row.nature) },
  ],
};

@Component({
  selector: 'app-familles-page',
  imports: [ReferentialListPage],
  template: `<app-referential-list [config]="config" />`,
  styleUrl: '../shared/page-host.css',
})
export class FamillesPage {
  protected readonly config = FAMILLES_CONFIG;
}
