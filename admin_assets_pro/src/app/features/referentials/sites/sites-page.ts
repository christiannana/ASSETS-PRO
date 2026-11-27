import { Component } from '@angular/core';
import { Site } from '../../../core/api/models/referentials';
import { ACTIVE_STATE } from '../../../core/ui/labels';
import { ACTIVE_OPTIONS, tagCell, textCell } from '../shared/cells';
import { ReferentialConfig } from '../shared/referential-config';
import { ReferentialListPage } from '../shared/referential-list-page';
import { SiteForm } from './site-form';

export const SITES_CONFIG: ReferentialConfig<Site> = {
  path: '/sites',
  resource: 'sites',
  title: 'Sites',
  subtitle: 'Implantations physiques de l\u2019organisation.',
  singular: 'Site',
  feminine: false,
  describe: (site) => `le site ${site.code}`,
  viewable: true,
  form: SiteForm,
  filters: [{ key: 'actif', label: 'État', options: ACTIVE_OPTIONS }],
  columns: [
    { key: 'code', label: 'Code', sort: 'code', cell: (row) => ({ text: row.code }) },
    { key: 'nom', label: 'Nom', sort: 'nom', cell: (row) => ({ text: row.nom }) },
    { key: 'ville', label: 'Ville', sort: 'ville', cell: (row) => textCell(row.ville) },
    { key: 'pays', label: 'Pays', sort: 'pays', cell: (row) => textCell(row.pays) },
    { key: 'actif', label: 'État', sort: 'actif', cell: (row) => tagCell(ACTIVE_STATE, String(row.actif)) },
  ],
};

@Component({
  selector: 'app-sites-page',
  imports: [ReferentialListPage],
  template: `<app-referential-list [config]="config" />`,
  styleUrl: '../shared/page-host.css',
})
export class SitesPage {
  protected readonly config = SITES_CONFIG;
}
