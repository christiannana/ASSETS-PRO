import { Component } from '@angular/core';
import { CentreCout } from '../../../core/api/models/referentials';
import { ACTIVE_STATE } from '../../../core/ui/labels';
import { ACTIVE_OPTIONS, tagCell } from '../shared/cells';
import { ReferentialConfig } from '../shared/referential-config';
import { ReferentialListPage } from '../shared/referential-list-page';
import { CentreCoutForm } from './centre-cout-form';

export const CENTRES_COUTS_CONFIG: ReferentialConfig<CentreCout> = {
  path: '/centres-couts',
  resource: 'centres-couts',
  title: 'Centres de coûts',
  subtitle: 'Imputation comptable des biens et des services.',
  singular: 'Centre de coûts',
  feminine: false,
  describe: (item) => `le centre de coûts ${item.code}`,
  form: CentreCoutForm,
  filters: [{ key: 'actif', label: 'État', options: ACTIVE_OPTIONS }],
  columns: [
    { key: 'code', label: 'Code', sort: 'code', cell: (row) => ({ text: row.code }) },
    { key: 'libelle', label: 'Libellé', sort: 'libelle', cell: (row) => ({ text: row.libelle }) },
    { key: 'actif', label: 'État', sort: 'actif', cell: (row) => tagCell(ACTIVE_STATE, String(row.actif)) },
  ],
};

@Component({
  selector: 'app-centres-couts-page',
  imports: [ReferentialListPage],
  template: `<app-referential-list [config]="config" />`,
  styleUrl: '../shared/page-host.css',
})
export class CentresCoutsPage {
  protected readonly config = CENTRES_COUTS_CONFIG;
}
