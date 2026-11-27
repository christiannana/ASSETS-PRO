import { Component } from '@angular/core';
import { Fournisseur } from '../../../core/api/models/referentials';
import { ACTIVE_STATE } from '../../../core/ui/labels';
import { ACTIVE_OPTIONS, tagCell, textCell } from '../shared/cells';
import { ReferentialConfig } from '../shared/referential-config';
import { ReferentialListPage } from '../shared/referential-list-page';
import { FournisseurForm } from './fournisseur-form';

export const FOURNISSEURS_CONFIG: ReferentialConfig<Fournisseur> = {
  path: '/fournisseurs',
  resource: 'fournisseurs',
  title: 'Fournisseurs',
  subtitle: 'Sociétés auprès desquelles les biens sont acquis.',
  singular: 'Fournisseur',
  feminine: false,
  describe: (item) => `le fournisseur ${item.code}`,
  form: FournisseurForm,
  filters: [{ key: 'actif', label: 'État', options: ACTIVE_OPTIONS }],
  columns: [
    { key: 'code', label: 'Code', sort: 'code', cell: (row) => ({ text: row.code }) },
    { key: 'raisonSociale', label: 'Raison sociale', sort: 'raisonSociale', cell: (row) => ({ text: row.raisonSociale }) },
    { key: 'contactNom', label: 'Contact', cell: (row) => textCell(row.contactNom) },
    { key: 'telephone', label: 'Téléphone', cell: (row) => textCell(row.telephone) },
    { key: 'email', label: 'E-mail', cell: (row) => textCell(row.email) },
    { key: 'actif', label: 'État', sort: 'actif', cell: (row) => tagCell(ACTIVE_STATE, String(row.actif)) },
  ],
};

@Component({
  selector: 'app-fournisseurs-page',
  imports: [ReferentialListPage],
  template: `<app-referential-list [config]="config" />`,
  styleUrl: '../shared/page-host.css',
})
export class FournisseursPage {
  protected readonly config = FOURNISSEURS_CONFIG;
}
