import { Component } from '@angular/core';
import { Categorie } from '../../../core/api/models/referentials';
import { DEPRECIATION_METHOD, YES_NO } from '../../../core/ui/labels';
import { formatRate } from '../../../core/ui/number-format';
import { tagCell, textCell } from '../shared/cells';
import { ReferentialConfig } from '../shared/referential-config';
import { ReferentialListPage } from '../shared/referential-list-page';
import { CategorieForm } from './categorie-form';

export const CATEGORIES_CONFIG: ReferentialConfig<Categorie> = {
  path: '/categories-biens',
  resource: 'categories-biens',
  title: 'Catégories de biens',
  subtitle: 'Classement fin des biens : préfixe de code et règles d\u2019amortissement par défaut.',
  singular: 'Catégorie',
  feminine: true,
  describe: (item) => `la catégorie ${item.code}`,
  form: CategorieForm,
  parents: [{ resource: 'familles', id: (row) => row.familleId }],
  filters: [
    { key: 'familleId', label: 'Famille', options: (_values, lookups) => lookups.options('familles') },
    {
      key: 'amortissable',
      label: 'Amortissement',
      options: [
        { value: 'true', label: 'Amortissables' },
        { value: 'false', label: 'Non amortissables' },
      ],
    },
  ],
  columns: [
    { key: 'code', label: 'Code', sort: 'code', width: '8%', cell: (row) => ({ text: row.code }) },
    {
      key: 'libelle',
      label: 'Libellé',
      sort: 'libelle',
      width: '28%',
      cell: (row) => ({ text: row.libelle }),
    },
    {
      key: 'famille',
      label: 'Famille',
      width: '16%',
      cell: (row, labelOf) => textCell(labelOf('familles', row.familleId)),
    },
    {
      key: 'prefixeCode',
      label: 'Préfixe',
      sort: 'prefixeCode',
      width: '8%',
      cell: (row) => ({ text: row.prefixeCode }),
    },
    {
      key: 'amortissable',
      label: 'Amortissable',
      width: '12%',
      cell: (row) => tagCell(YES_NO, String(row.amortissable)),
    },
    {
      key: 'mode',
      label: 'Mode',
      width: '10%',
      cell: (row) => tagCell(DEPRECIATION_METHOD, row.modeAmortissementDefaut),
    },
    {
      key: 'duree',
      label: 'Durée',
      width: '8%',
      align: 'end',
      cell: (row) =>
        row.dureeAmortissementDefautMois === null
          ? textCell(null)
          : { text: `${row.dureeAmortissementDefautMois} mois` },
    },
    {
      key: 'taux',
      label: 'Taux',
      width: '6%',
      align: 'end',
      cell: (row) => (row.tauxDefaut === null ? textCell(null) : { text: `${formatRate(Number(row.tauxDefaut))} %` }),
    },
  ],
};

@Component({
  selector: 'app-categories-page',
  imports: [ReferentialListPage],
  template: `<app-referential-list [config]="config" />`,
  styleUrl: '../shared/page-host.css',
})
export class CategoriesPage {
  protected readonly config = CATEGORIES_CONFIG;
}
