import { Component } from '@angular/core';
import { Zone } from '../../../core/api/models/referentials';
import { textCell } from '../shared/cells';
import { ReferentialConfig } from '../shared/referential-config';
import { ReferentialListPage } from '../shared/referential-list-page';
import { ZoneForm } from './zone-form';

export const ZONES_CONFIG: ReferentialConfig<Zone> = {
  path: '/zones',
  resource: 'zones',
  title: 'Zones',
  subtitle: 'Parties d\u2019une localisation.',
  singular: 'Zone',
  feminine: true,
  describe: (item) => `la zone ${item.code}`,
  form: ZoneForm,
  siteFilter: true,
  parents: [{ resource: 'localisations', id: (row) => row.localisationId }],
  filters: [
    { key: 'siteId', label: 'Site', options: (_values, lookups) => lookups.options('sites') },
    {
      key: 'localisationId',
      label: 'Localisation',
      resetOn: ['siteId'],
      options: (values, lookups) => lookups.options('localisations', { siteId: values['siteId'] || undefined }),
    },
  ],
  columns: [
    { key: 'code', label: 'Code', sort: 'code', cell: (row) => ({ text: row.code }) },
    { key: 'nom', label: 'Nom', sort: 'nom', cell: (row) => ({ text: row.nom }) },
    {
      key: 'localisation',
      label: 'Localisation',
      cell: (row, labelOf) => textCell(labelOf('localisations', row.localisationId)),
    },
  ],
};

@Component({
  selector: 'app-zones-page',
  imports: [ReferentialListPage],
  template: `<app-referential-list [config]="config" />`,
  styleUrl: '../shared/page-host.css',
})
export class ZonesPage {
  protected readonly config = ZONES_CONFIG;
}
