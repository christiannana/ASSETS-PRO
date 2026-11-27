import { Component } from '@angular/core';
import { Localisation } from '../../../core/api/models/referentials';
import { LOCATION_TYPE } from '../../../core/ui/labels';
import { tagCell, textCell } from '../shared/cells';
import { ReferentialConfig } from '../shared/referential-config';
import { ReferentialListPage } from '../shared/referential-list-page';
import { LocalisationForm } from './localisation-form';

export const LOCALISATIONS_CONFIG: ReferentialConfig<Localisation> = {
  path: '/localisations',
  resource: 'localisations',
  title: 'Localisations',
  subtitle: 'Bâtiments et étages d\u2019un site.',
  singular: 'Localisation',
  feminine: true,
  describe: (item) => `la localisation ${item.code}`,
  form: LocalisationForm,
  siteFilter: true,
  parents: [{ resource: 'sites', id: (row) => row.siteId }],
  filters: [{ key: 'siteId', label: 'Site', options: (_values, lookups) => lookups.options('sites') }],
  columns: [
    { key: 'code', label: 'Code', sort: 'code', cell: (row) => ({ text: row.code }) },
    { key: 'nom', label: 'Nom', sort: 'nom', cell: (row) => ({ text: row.nom }) },
    { key: 'type', label: 'Type', sort: 'type', cell: (row) => tagCell(LOCATION_TYPE, row.type) },
    { key: 'site', label: 'Site', cell: (row, labelOf) => textCell(labelOf('sites', row.siteId)) },
  ],
};

@Component({
  selector: 'app-localisations-page',
  imports: [ReferentialListPage],
  template: `<app-referential-list [config]="config" />`,
  styleUrl: '../shared/page-host.css',
})
export class LocalisationsPage {
  protected readonly config = LOCALISATIONS_CONFIG;
}
