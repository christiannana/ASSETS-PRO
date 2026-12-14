import { Component } from '@angular/core';
import { Emplacement } from '../../../core/api/models/referentials';
import { PLACE_TYPE, optionsOf } from '../../../core/ui/labels';
import { tagCell, textCell } from '../shared/cells';
import { ReferentialConfig } from '../shared/referential-config';
import { ReferentialListPage } from '../shared/referential-list-page';
import { EmplacementForm } from './emplacement-form';

export const EMPLACEMENTS_CONFIG: ReferentialConfig<Emplacement> = {
  path: '/emplacements',
  resource: 'emplacements',
  title: 'Emplacements',
  subtitle: 'Lieux précis où se trouvent les biens : bureau, salle, entrepôt…',
  singular: 'Emplacement',
  feminine: false,
  describe: (item) => `l\u2019emplacement ${item.code}`,
  form: EmplacementForm,
  siteFilter: true,
  parents: [{ resource: 'zones', id: (row) => row.zoneId }],
  filters: [
    { key: 'siteId', label: 'Site', options: (_values, lookups) => lookups.options('sites') },
    {
      key: 'zoneId',
      label: 'Zone',
      resetOn: ['siteId'],
      options: (values, lookups) => lookups.options('zones', { siteId: values['siteId'] || undefined }),
    },
    { key: 'type', label: 'Type', options: optionsOf(PLACE_TYPE) },
  ],
  columns: [
    { key: 'code', label: 'Code', sort: 'code', width: '10%', cell: (row) => ({ text: row.code }) },
    { key: 'nom', label: 'Nom', sort: 'nom', width: '34%', cell: (row) => ({ text: row.nom }) },
    { key: 'type', label: 'Type', sort: 'type', width: '12%', cell: (row) => tagCell(PLACE_TYPE, row.type) },
    {
      key: 'zone',
      label: 'Zone',
      width: '28%',
      cell: (row, labelOf) => textCell(labelOf('zones', row.zoneId)),
    },
    {
      key: 'capacite',
      label: 'Capacité',
      sort: 'capacite',
      width: '12%',
      align: 'end',
      cell: (row) => textCell(row.capacite),
    },
  ],
};

@Component({
  selector: 'app-emplacements-page',
  imports: [ReferentialListPage],
  template: `<app-referential-list [config]="config" />`,
  styleUrl: '../shared/page-host.css',
})
export class EmplacementsPage {
  protected readonly config = EMPLACEMENTS_CONFIG;
}
