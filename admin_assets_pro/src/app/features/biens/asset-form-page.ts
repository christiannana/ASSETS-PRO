import { Component, computed, effect, inject, resource, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { form, required, validate, disabled } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { ApiError, toApiError } from '../../core/api/api-error';
import { Asset } from '../../core/api/models/assets';
import { Page } from '../../core/api/models/page';
import { Categorie } from '../../core/api/models/referentials';
import { SessionStore } from '../../core/auth/session-store';
import { SiteContext } from '../../core/auth/site-context';
import { errorLines } from '../../core/ui/api-messages';
import { DateField, SelectField, TextField } from '../../core/ui/form-fields';
import { Icon } from '../../core/ui/icon';
import {
  ASSET_CONDITION,
  ASSET_STATUS,
  CREATION_STATUS,
  DEPRECIATION_METHOD,
  EDITABLE_STATUS,
  isTerminalStatus,
  optionsOf,
} from '../../core/ui/labels';
import { Notifier } from '../../core/ui/notifier';
import { PageHeader } from '../../core/ui/page-header';
import { optionalNumber, parseNumber, requiredText } from '../referentials/shared/form-utils';
import { lookupOptions } from '../referentials/shared/lookup-options';
import {
  AssetFormModel,
  createPayload,
  emptyAssetModel,
  isEmptyUpdate,
  modelFromAsset,
  updatePayload,
} from './asset-form-model';
import { ResolvedPlace, resolvePlace } from './place';

const DEVISE = /^[A-Za-z]{3}$/;

/**
 * Création (`/biens/nouveau`) et modification (`/biens/:id/modifier`) d'un bien. Une seule page,
 * un seul formulaire : la modification n'envoie que les champs changés, avec `version`.
 */
@Component({
  selector: 'app-asset-form-page',
  imports: [MatButton, RouterLink, PageHeader, Icon, TextField, SelectField, DateField],
  templateUrl: './asset-form-page.html',
  styleUrl: './asset-form-page.css',
})
export class AssetFormPage {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly notifier = inject(Notifier);
  private readonly site = inject(SiteContext);
  protected readonly session = inject(SessionStore);

  private readonly id = toSignal(this.route.paramMap.pipe(map((params) => params.get('id'))), {
    initialValue: this.route.snapshot.paramMap.get('id'),
  });
  protected readonly editing = computed(() => this.id() !== null);

  protected readonly model = signal<AssetFormModel>({ ...emptyAssetModel(), siteId: this.site.siteId() ?? '' });
  /** Vrai dès que l'API a refusé de toucher à l'amortissement (409 `AMORTISSEMENT_EXISTANT`). */
  protected readonly depreciationLocked = signal(false);

  protected readonly assetForm = form(this.model, (path) => {
    requiredText(path.designation, 'La désignation est requise.');
    validate(path.categorieId, ({ value }) =>
      !this.editing() && value() === '' ? { kind: 'required', message: 'La catégorie est requise.' } : null,
    );
    required(path.emplacementId, { message: 'L’emplacement est requis.' });
    validate(path.dateAcquisition, ({ value }) =>
      value() === null ? { kind: 'required', message: 'La date d’acquisition est requise.' } : null,
    );
    required(path.valeurAcquisition, { message: 'La valeur d’acquisition est requise.' });
    optionalNumber(path.valeurAcquisition, { label: 'La valeur', min: 0 });
    optionalNumber(path.valeurResiduelle, { label: 'La valeur résiduelle', min: 0 });
    validate(path.valeurResiduelle, ({ value, valueOf }) => {
      const residual = parseNumber(value());
      const acquisition = parseNumber(valueOf(path.valeurAcquisition));
      return residual !== null && acquisition !== null && residual > acquisition
        ? { kind: 'max', message: 'La valeur résiduelle ne peut pas dépasser la valeur d’acquisition.' }
        : null;
    });
    validate(path.devise, ({ value }) =>
      value().trim() === '' || DEVISE.test(value().trim())
        ? null
        : { kind: 'pattern', message: 'La devise comporte 3 lettres (XAF, EUR…).' },
    );
    optionalNumber(path.dureeAmortissementMois, { label: 'La durée', min: 1, integer: true });
    optionalNumber(path.tauxAmortissement, { label: 'Le taux', min: 0, max: 100 });
    optionalNumber(path.coefficientDegressif, { label: 'Le coefficient', min: 0 });
    disabled(path.localisationId, ({ valueOf }) => valueOf(path.siteId) === '');
    disabled(path.zoneId, ({ valueOf }) => valueOf(path.localisationId) === '');
    disabled(path.emplacementId, ({ valueOf }) => valueOf(path.zoneId) === '');
    disabled(path.categorieId, () => this.editing());
    disabled(path.valeurAcquisition, () => this.depreciationLocked());
    disabled(path.valeurResiduelle, () => this.depreciationLocked());
    disabled(path.dateMiseEnService, () => this.depreciationLocked());
    disabled(path.modeAmortissement, () => this.depreciationLocked());
    disabled(path.dureeAmortissementMois, () => this.depreciationLocked());
    disabled(path.tauxAmortissement, () => this.depreciationLocked());
    disabled(path.coefficientDegressif, () => this.depreciationLocked());
  });

  protected readonly saving = signal(false);
  protected readonly lines = signal<string[]>([]);
  /** 409 `CONFLIT_VERSION` : quelqu'un d'autre a modifié ce bien depuis l'ouverture de la page. */
  protected readonly conflict = signal(false);
  protected readonly original = signal<Asset | null>(null);
  protected readonly placeLoading = signal(false);

  protected readonly asset = resource({
    params: () => this.id(),
    loader: ({ params }) => (params ? firstValueFrom(this.api.get<Asset>(`/biens/${params}`)) : Promise.resolve(null)),
  });

  protected readonly loadError = computed(() => {
    const error: unknown = this.asset.error();
    return error ? toApiError(error).message : null;
  });
  protected readonly isExited = computed(() => {
    const asset = this.original();
    return asset !== null && isTerminalStatus(asset.statut);
  });

  private readonly categories = resource({
    params: () => (this.editing() ? null : true),
    loader: async () => {
      try {
        return (await firstValueFrom(this.api.get<Page<Categorie>>('/categories-biens', { limit: 100 }))).data;
      } catch {
        return [] as Categorie[];
      }
    },
  });
  protected readonly categoryOptions = computed(() =>
    (this.categories.value() ?? []).map((item) => ({ value: item.id, label: `${item.code} — ${item.libelle}` })),
  );
  private readonly category = computed(() =>
    (this.categories.value() ?? []).find((item) => item.id === this.model().categorieId),
  );

  protected readonly effectiveMode = computed(
    () => this.model().modeAmortissement || this.category()?.modeAmortissementDefaut || '',
  );
  protected readonly showDuration = computed(() => this.effectiveMode() !== 'NON_AMORTISSABLE');
  protected readonly showCoefficient = computed(() => this.effectiveMode() === 'DEGRESSIF');

  /** « Hérité de la catégorie : linéaire, 60 mois, 20 % » (création seulement). */
  protected readonly inherited = computed(() => {
    const category = this.category();
    if (this.editing() || !category) {
      return '';
    }
    if (!category.amortissable) {
      return `La catégorie « ${category.libelle} » n’est pas amortissable.`;
    }
    const parts = [DEPRECIATION_METHOD[category.modeAmortissementDefaut]?.label ?? category.modeAmortissementDefaut];
    if (category.dureeAmortissementDefautMois !== null) {
      parts.push(`${category.dureeAmortissementDefautMois} mois`);
    }
    if (category.tauxDefaut !== null) {
      parts.push(`${category.tauxDefaut} %`);
    }
    return `Hérité de la catégorie « ${category.libelle} » : ${parts.join(', ')}. Laissez vide pour le garder.`;
  });

  protected readonly conditionOptions = optionsOf(ASSET_CONDITION);
  protected readonly modeOptions = optionsOf(DEPRECIATION_METHOD);
  protected readonly statusOptions = computed(() =>
    (this.editing() ? EDITABLE_STATUS : CREATION_STATUS).map((value) => ({
      value,
      label: ASSET_STATUS[value].label,
    })),
  );

  protected readonly sites = lookupOptions('sites', () => this.model().siteId);
  protected readonly localisations = lookupOptions(
    'localisations',
    () => this.model().localisationId,
    () => ({ siteId: this.model().siteId || undefined }),
  );
  protected readonly zones = lookupOptions(
    'zones',
    () => this.model().zoneId,
    () => ({ localisationId: this.model().localisationId || undefined }),
  );
  protected readonly emplacements = lookupOptions(
    'emplacements',
    () => this.model().emplacementId,
    () => ({ zoneId: this.model().zoneId || undefined }),
  );
  protected readonly services = lookupOptions('services', () => this.model().serviceId);
  protected readonly centresCouts = lookupOptions('centres-couts', () => this.model().centreCoutId);
  protected readonly fournisseurs = lookupOptions('fournisseurs', () => this.model().fournisseurId);
  protected readonly responsables = lookupOptions('users', () => this.model().responsableId);

  protected readonly canSave = computed(
    () => this.assetForm().valid() && !this.saving() && !this.isExited() && (!this.editing() || this.original() !== null),
  );
  protected readonly backLink = computed(() => (this.editing() ? ['/biens', this.id() ?? ''] : ['/biens']));
  protected readonly title = computed(() => {
    const asset = this.original();
    return this.editing() ? `Modifier ${asset?.codeBien ?? 'le bien'}` : 'Nouveau bien';
  });

  /** Dernier niveau connu de la cascade : sert à savoir si l'utilisateur vient de le changer. */
  private readonly lastLevel = { site: '', localisation: '', zone: '' };

  constructor() {
    this.lastLevel.site = this.model().siteId;

    const siteId = computed(() => this.model().siteId);
    const localisationId = computed(() => this.model().localisationId);
    const zoneId = computed(() => this.model().zoneId);
    // Changer un niveau vide ceux d'en dessous (la cascade se propage d'un effet au suivant).
    effect(() => this.onLevelChanged('site', siteId(), 'localisationId'));
    effect(() => this.onLevelChanged('localisation', localisationId(), 'zoneId'));
    effect(() => this.onLevelChanged('zone', zoneId(), 'emplacementId'));

    effect(() => {
      const loaded = this.asset.value();
      if (loaded) {
        untracked(() => this.load(loaded));
      }
    });
  }

  private onLevelChanged(
    level: 'site' | 'localisation' | 'zone',
    value: string,
    child: 'localisationId' | 'zoneId' | 'emplacementId',
  ): void {
    untracked(() => {
      const previous = this.lastLevel[level];
      this.lastLevel[level] = value;
      if (previous !== '' && previous !== value) {
        this.model.update((current) => ({ ...current, [child]: '' }));
      }
    });
  }

  private load(asset: Asset): void {
    this.original.set(asset);
    this.model.set(modelFromAsset(asset));
    this.lines.set([]);
    this.conflict.set(false);
    this.placeLoading.set(true);
    void resolvePlace(this.api, asset.emplacementId).then((place) => {
      this.placeLoading.set(false);
      if (place && this.original()?.id === asset.id) {
        this.applyPlace(place);
      }
    });
  }

  private applyPlace(place: ResolvedPlace): void {
    // Les niveaux « connus » sont réglés avant la valeur : la cascade n'efface donc rien.
    this.lastLevel.site = place.siteId;
    this.lastLevel.localisation = place.localisationId;
    this.lastLevel.zone = place.zoneId;
    this.model.update((current) => ({
      ...current,
      siteId: place.siteId,
      localisationId: place.localisationId,
      zoneId: place.zoneId,
      emplacementId: place.emplacementId,
    }));
  }

  protected reloadAfterConflict(): void {
    this.asset.reload();
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) {
      return;
    }
    this.saving.set(true);
    this.lines.set([]);
    this.conflict.set(false);
    try {
      const original = this.original();
      if (this.editing() && original) {
        const payload = updatePayload(original, this.model(), this.depreciationLocked());
        if (isEmptyUpdate(payload)) {
          this.notifier.success('Aucune modification à enregistrer.');
        } else {
          await firstValueFrom(this.api.patch<Asset>(`/biens/${original.id}`, payload));
          this.notifier.success(`Bien ${original.codeBien} enregistré.`);
        }
        await this.router.navigate(['/biens', original.id]);
      } else {
        const created = await firstValueFrom(this.api.post<Asset>('/biens', createPayload(this.model())));
        this.notifier.success(`Bien ${created.codeBien} créé.`);
        await this.router.navigate(['/biens', created.id]);
      }
    } catch (error) {
      this.onSaveError(toApiError(error));
    } finally {
      this.saving.set(false);
    }
  }

  private onSaveError(error: ApiError): void {
    if (error.code === 'CONFLIT_VERSION') {
      this.conflict.set(true);
      return;
    }
    if (error.code === 'AMORTISSEMENT_EXISTANT') {
      this.freezeDepreciation();
    }
    this.lines.set(errorLines(error));
  }

  /** Remet les champs d'amortissement à leur valeur d'origine et les fige. */
  private freezeDepreciation(): void {
    const original = this.original();
    if (original) {
      const initial = modelFromAsset(original);
      this.model.update((current) => ({
        ...current,
        valeurAcquisition: initial.valeurAcquisition,
        valeurResiduelle: initial.valeurResiduelle,
        dateMiseEnService: initial.dateMiseEnService,
        modeAmortissement: initial.modeAmortissement,
        dureeAmortissementMois: initial.dureeAmortissementMois,
        tauxAmortissement: initial.tauxAmortissement,
        coefficientDegressif: initial.coefficientDegressif,
      }));
    }
    this.depreciationLocked.set(true);
  }
}