import { Component } from '@angular/core';
import { Service } from '../../../core/api/models/referentials';
import { ACTIVE_STATE } from '../../../core/ui/labels';
import { ACTIVE_OPTIONS, tagCell, textCell } from '../shared/cells';
import { ReferentialConfig } from '../shared/referential-config';
import { ReferentialListPage } from '../shared/referential-list-page';
import { ServiceCentresForm } from './service-centres-form';
import { ServiceForm } from './service-form';

export const SERVICES_CONFIG: ReferentialConfig<Service> = {
  path: '/services',
  resource: 'services',
  title: 'Services',
  subtitle: 'Organisation de l\u2019entreprise, avec services parents et centres de coûts.',
  singular: 'Service',
  feminine: false,
  describe: (item) => `le service ${item.code}`,
  form: ServiceForm,
  siteFilter: true,
  parents: [
    { resource: 'services', id: (row) => row.parentId },
    { resource: 'sites', id: (row) => row.siteId },
  ],
  actions: [
    {
      id: 'centres-couts',
      icon: 'payments',
      label: 'Centres de coûts',
      permission: 'update',
      title: (item) => `Centres de coûts — ${item.code}`,
      form: ServiceCentresForm,
    },
  ],
  filters: [
    { key: 'siteId', label: 'Site', options: (_values, lookups) => lookups.options('sites') },
    { key: 'actif', label: 'État', options: ACTIVE_OPTIONS },
  ],
  columns: [
    { key: 'code', label: 'Code', sort: 'code', cell: (row) => ({ text: row.code }) },
    { key: 'nom', label: 'Nom', sort: 'nom', cell: (row) => ({ text: row.nom }) },
    { key: 'parent', label: 'Parent', cell: (row, labelOf) => textCell(labelOf('services', row.parentId)) },
    { key: 'site', label: 'Site', cell: (row, labelOf) => textCell(labelOf('sites', row.siteId)) },
    { key: 'actif', label: 'État', sort: 'actif', cell: (row) => tagCell(ACTIVE_STATE, String(row.actif)) },
  ],
};

@Component({
  selector: 'app-services-page',
  imports: [ReferentialListPage],
  template: `<app-referential-list [config]="config" />`,
  styleUrl: '../shared/page-host.css',
})
export class ServicesPage {
  protected readonly config = SERVICES_CONFIG;
}
