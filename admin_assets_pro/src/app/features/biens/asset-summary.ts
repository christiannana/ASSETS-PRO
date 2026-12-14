import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { ApiClient } from '../../core/api/api-client';
import { LookupService } from '../../core/api/lookups';
import { Asset } from '../../core/api/models/assets';
import { SessionStore } from '../../core/auth/session-store';
import { formatDate, formatDateTime } from '../../core/ui/date-format';
import { ASSET_CONDITION, DEPRECIATION_METHOD, ASSET_NATURE, statusLabel } from '../../core/ui/labels';
import { MoneyPipe, formatRate } from '../../core/ui/number-format';
import { StatusTag } from '../../core/ui/status-tag';
import { ASSET_STATUS } from '../../core/ui/labels';
import { resolvePlace } from './place';

interface Fact {
  label: string;
  value: string;
  tag?: { label: string; tone: 'primary' | 'success' | 'warning' | 'danger' | 'neutral' | 'strong' };
  mono?: boolean;
}

interface Section {
  title: string;
  facts: Fact[];
}

const EMPTY = '—';
const money = new MoneyPipe();

/** Onglet « Résumé » : toutes les valeurs du bien, en lecture seule. */
@Component({
  selector: 'app-asset-summary',
  imports: [StatusTag],
  template: `
    @if (asset().urlPhoto && !photoBroken()) {
      <figure class="photo">
        <img [src]="asset().urlPhoto" [alt]="'Photo de ' + asset().designation" (error)="photoBroken.set(true)" />
      </figure>
    } @else if (asset().urlPhoto && photoBroken()) {
      <p class="photo-missing">La photo n’a pas pu être affichée.</p>
    }
    @for (section of sections(); track section.title) {
      <section class="card" [attr.aria-label]="section.title">
        <h2>{{ section.title }}</h2>
        <dl>
          @for (fact of section.facts; track fact.label) {
            <div class="fact">
              <dt>{{ fact.label }}</dt>
              <dd [class.mono]="fact.mono" [class.empty]="fact.value === '—'">
                @if (fact.tag; as tag) {
                  <app-status-tag [label]="tag.label" [tone]="tag.tone" />
                } @else {
                  {{ fact.value }}
                }
              </dd>
            </div>
          }
        </dl>
      </section>
    }
  `,
  styleUrl: './asset-summary.css',
})
export class AssetSummary {
  readonly asset = input.required<Asset>();

  private readonly api = inject(ApiClient);
  private readonly lookups = inject(LookupService);
  private readonly session = inject(SessionStore);
  private readonly place = signal<string | null>(null);
  private readonly placeFailed = signal(false);
  protected readonly photoBroken = signal(false);

  constructor() {
    effect(() => {
      const asset = this.asset();
      untracked(() => {
        this.photoBroken.set(false);
        void this.lookups.ensure('services', [asset.serviceId]);
        void this.lookups.ensure('centres-couts', [asset.centreCoutId]);
        void this.lookups.ensure('fournisseurs', [asset.fournisseurId]);
        if (this.session.has('users:read')) {
          void this.lookups.ensure('users', [asset.responsableId]);
        }
        this.place.set(null);
        this.placeFailed.set(false);
        void resolvePlace(this.api, asset.emplacementId).then((resolved) => {
          if (this.asset().id !== asset.id) {
            return;
          }
          this.place.set(resolved?.label ?? null);
          this.placeFailed.set(resolved === null);
        });
      });
    });
  }

  protected readonly sections = computed<Section[]>(() => {
    const asset = this.asset();
    const text = (value: string | null | undefined): string => (value && value.trim() !== '' ? value : EMPTY);
    const label = (resource: Parameters<LookupService['labelOf']>[0], id: string | null): string =>
      id ? this.lookups.labelOf(resource, id) || EMPTY : EMPTY;
    const condition = statusLabel(ASSET_CONDITION, asset.etat);
    const status = statusLabel(ASSET_STATUS, asset.statut);
    const mode = statusLabel(DEPRECIATION_METHOD, asset.modeAmortissement).label;
    const decimal = (value: string | null): string => (value === null || value === '' ? EMPTY : formatRate(Number(value)));

    let placeValue = this.place() ?? 'Recherche du lieu…';
    if (this.placeFailed()) {
      placeValue = 'Lieu non lisible avec vos droits.';
    }
    let responsable = EMPTY;
    if (asset.responsableId) {
      responsable = this.session.has('users:read') ? label('users', asset.responsableId) : 'Non affiché avec vos droits';
    }

    const sections: Section[] = [
      {
        title: 'Identité',
        facts: [
          { label: 'Code du bien', value: asset.codeBien, mono: true },
          { label: 'Désignation', value: asset.designation },
          { label: 'Description', value: text(asset.description) },
          { label: 'Catégorie', value: asset.categorie.libelle },
          { label: 'Famille', value: asset.famille.libelle },
          { label: 'Nature', value: statusLabel(ASSET_NATURE, asset.famille.nature).label },
          { label: 'Statut', value: status.label, tag: status },
          { label: 'État', value: condition.label, tag: condition },
        ],
      },
      {
        title: 'Lieu et affectation',
        facts: [
          { label: 'Lieu', value: placeValue },
          { label: 'Service', value: label('services', asset.serviceId) },
          { label: 'Centre de coûts', value: label('centres-couts', asset.centreCoutId) },
          { label: 'Responsable', value: responsable },
          { label: 'Fournisseur', value: label('fournisseurs', asset.fournisseurId) },
        ],
      },
      {
        title: 'Achat',
        facts: [
          { label: 'Date d’acquisition', value: formatDate(asset.dateAcquisition) || EMPTY },
          { label: 'Mise en service', value: formatDate(asset.dateMiseEnService) || EMPTY },
          { label: 'Fin de garantie', value: formatDate(asset.garantieFin) || EMPTY },
          { label: 'Valeur d’acquisition', value: `${money.transform(asset.valeurAcquisition)} ${asset.devise}` },
          { label: 'Valeur résiduelle', value: `${money.transform(asset.valeurResiduelle)} ${asset.devise}` },
          { label: 'Marque', value: text(asset.marque) },
          { label: 'Modèle', value: text(asset.modele) },
          { label: 'Numéro de série', value: text(asset.numeroSerie) },
        ],
      },
      {
        title: 'Amortissement',
        facts: [
          { label: 'Mode', value: mode },
          {
            label: 'Durée',
            value: asset.dureeAmortissementMois === null ? EMPTY : `${asset.dureeAmortissementMois} mois`,
          },
          { label: 'Taux', value: asset.tauxAmortissement === null ? EMPTY : `${decimal(asset.tauxAmortissement)} %` },
          { label: 'Coefficient dégressif', value: decimal(asset.coefficientDegressif) },
        ],
      },
    ];

    if (asset.dateSortie) {
      sections.push({
        title: 'Sortie du patrimoine',
        facts: [
          { label: 'Date de sortie', value: formatDate(asset.dateSortie) || EMPTY },
          { label: 'Motif', value: text(asset.motifSortie) },
          {
            label: 'Valeur de cession',
            value: asset.valeurCession === null ? EMPTY : `${money.transform(asset.valeurCession)} ${asset.devise}`,
          },
        ],
      });
    }

    const attributes = Object.entries(asset.attributsSpecifiques ?? {});
    if (attributes.length > 0) {
      sections.push({
        title: 'Attributs spécifiques',
        facts: attributes.map(([key, value]) => ({
          label: key,
          value: typeof value === 'string' ? value : JSON.stringify(value),
        })),
      });
    }

    sections.push({
      title: 'Suivi',
      facts: [
        { label: 'Créé le', value: formatDateTime(asset.createdAt) || EMPTY },
        { label: 'Modifié le', value: formatDateTime(asset.updatedAt) || EMPTY },
        { label: 'Version', value: String(asset.version) },
      ],
    });
    return sections;
  });
}
