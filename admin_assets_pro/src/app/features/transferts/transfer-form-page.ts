import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { disabled, form, validate } from '@angular/forms/signals';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatTooltip } from '@angular/material/tooltip';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { ApiError, toApiError } from '../../core/api/api-error';
import { AssetListItem } from '../../core/api/models/assets';
import { Transfer } from '../../core/api/models/transfers';
import { SessionStore } from '../../core/auth/session-store';
import { SiteContext } from '../../core/auth/site-context';
import { errorLines } from '../../core/ui/api-messages';
import { SelectField, TextField } from '../../core/ui/form-fields';
import { Icon } from '../../core/ui/icon';
import { ASSET_STATUS, optionsOf, statusLabel, TRANSFER_TYPE } from '../../core/ui/labels';
import { Notifier } from '../../core/ui/notifier';
import { PageHeader } from '../../core/ui/page-header';
import { requiredText } from '../referentials/shared/form-utils';
import { lookupOptions } from '../referentials/shared/lookup-options';
import { isEditable } from './transfer-actions';
import { TransferAssetPicker } from './transfer-asset-picker';
import {
  allowsResponsible,
  createPayload,
  emptyTransferModel,
  FormLine,
  lineFromAsset,
  linesFromTransfer,
  MAX_LINES,
  MAX_MOTIF,
  MAX_OBSERVATION,
  modelFromTransfer,
  requiresPlace,
  requiresResponsible,
  TransferFormModel,
  updatePayload,
} from './transfer-form-model';

const TYPE_HELP: Record<string, string> = {
  TRANSFERT:
    'Déplace les biens vers un nouvel emplacement. Le service et le responsable de destination sont facultatifs.',
  AFFECTATION:
    'Confie les biens à un responsable. L’emplacement et le service de destination sont facultatifs.',
  RETOUR:
    'Rend les biens à un entrepôt. Aucun responsable : les biens n’ont plus de responsable après le retour.',
};

/**
 * Création (`/transferts/nouveau`) et modification d'un brouillon (`/transferts/:id/modifier`) :
 * type et motif, destination, biens, sur une seule page.
 */
@Component({
  selector: 'app-transfer-form-page',
  imports: [
    MatButton,
    MatIconButton,
    MatTooltip,
    RouterLink,
    PageHeader,
    Icon,
    TextField,
    SelectField,
    TransferAssetPicker,
  ],
  templateUrl: './transfer-form-page.html',
  styleUrl: './transfer-form-page.css',
})
export class TransferFormPage {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly notifier = inject(Notifier);
  private readonly site = inject(SiteContext);
  private readonly host = inject(ElementRef);
  protected readonly session = inject(SessionStore);

  private readonly id = toSignal(this.route.paramMap.pipe(map((params) => params.get('id'))), {
    initialValue: this.route.snapshot.paramMap.get('id'),
  });
  protected readonly editing = computed(() => this.id() !== null);

  protected readonly maxLines = MAX_LINES;
  protected readonly maxObservation = MAX_OBSERVATION;

  protected readonly model = signal<TransferFormModel>({
    ...emptyTransferModel(),
    siteId: this.site.siteId() ?? '',
  });
  protected readonly transferForm = form(this.model, (path) => {
    requiredText(path.motif, 'Le motif est requis.');
    validate(path.motif, ({ value }) =>
      value().length > MAX_MOTIF
        ? { kind: 'maxLength', message: `Le motif est limité à ${MAX_MOTIF} caractères.` }
        : null,
    );
    validate(path.emplacementId, ({ value, valueOf }) =>
      requiresPlace(valueOf(path.type)) && value() === ''
        ? { kind: 'required', message: 'L’emplacement de destination est requis.' }
        : null,
    );
    validate(path.responsableId, ({ value, valueOf }) =>
      requiresResponsible(valueOf(path.type)) && value() === ''
        ? { kind: 'required', message: 'Le responsable de destination est requis.' }
        : null,
    );
    disabled(path.localisationId, ({ valueOf }) => valueOf(path.siteId) === '');
    disabled(path.zoneId, ({ valueOf }) => valueOf(path.localisationId) === '');
    disabled(path.emplacementId, ({ valueOf }) => valueOf(path.zoneId) === '');
    disabled(path.responsableId, ({ valueOf }) => !allowsResponsible(valueOf(path.type)));
  });

  /** Les biens sont un tableau : un simple signal, pas un champ de formulaire. */
  protected readonly lines = signal<FormLine[]>([]);
  protected readonly taken = computed(() => new Set(this.lines().map((line) => line.bienId)));
  protected readonly saving = signal(false);
  protected readonly messages = signal<string[]>([]);
  /** 409 `CONFLIT_VERSION` : quelqu'un d'autre a modifié le brouillon depuis l'ouverture de la page. */
  protected readonly conflict = signal(false);
  protected readonly original = signal<Transfer | null>(null);

  protected readonly transfer = resource({
    params: () => this.id(),
    loader: ({ params }) =>
      params
        ? firstValueFrom(this.api.get<Transfer>(`/transferts/${params}`))
        : Promise.resolve(null),
  });
  protected readonly loadError = computed(() => {
    const error: unknown = this.transfer.error();
    return error ? toApiError(error).message : null;
  });
  protected readonly notEditable = computed(() => {
    const transfer = this.original();
    return transfer !== null && !isEditable(transfer.statut);
  });

  protected readonly canAssign = computed(() => this.session.has('users:read'));
  protected readonly typeOptions = computed(() => {
    const current = this.model().type;
    return optionsOf(TRANSFER_TYPE).filter(
      // Sans `users:read`, impossible de choisir le responsable : on n'offre pas l'affectation.
      (option) => option.value !== 'AFFECTATION' || this.canAssign() || current === 'AFFECTATION',
    );
  });
  protected readonly typeHint = computed(() => {
    const help = TYPE_HELP[this.model().type] ?? '';
    return this.canAssign()
      ? help
      : `${help} L’affectation exige de pouvoir choisir un responsable (droit « users:read »).`;
  });
  protected readonly isReturn = computed(() => this.model().type === 'RETOUR');
  protected readonly showResponsible = computed(
    () =>
      allowsResponsible(this.model().type) &&
      (this.canAssign() || this.model().responsableId !== ''),
  );
  protected readonly placeRequired = computed(() => requiresPlace(this.model().type));
  protected readonly responsibleRequired = computed(() => requiresResponsible(this.model().type));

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
    () => ({
      zoneId: this.model().zoneId || undefined,
      type: this.isReturn() ? 'ENTREPOT' : undefined,
    }),
  );
  protected readonly services = lookupOptions('services', () => this.model().serviceId);
  protected readonly responsables = lookupOptions(
    'users',
    () => this.model().responsableId,
    () => ({ actif: 'true' }),
  );

  protected readonly canSave = computed(
    () =>
      this.transferForm().valid() &&
      // Un champ désactivé (cascade non commencée) échappe à la validation : on revérifie ici.
      (!this.placeRequired() || this.model().emplacementId !== '') &&
      (!this.responsibleRequired() || this.model().responsableId !== '') &&
      this.lines().length >= 1 &&
      this.lines().length <= MAX_LINES &&
      this.lines().every((line) => line.observation.length <= MAX_OBSERVATION) &&
      !this.saving() &&
      !this.notEditable() &&
      (!this.editing() || this.original() !== null),
  );
  protected readonly backLink = computed(() =>
    this.editing() ? ['/transferts', this.id() ?? ''] : ['/transferts'],
  );
  protected readonly title = computed(() => {
    const transfer = this.original();
    return this.editing()
      ? `Modifier ${transfer?.reference ?? 'le transfert'}`
      : 'Nouveau transfert';
  });
  protected readonly assetStatus = (value: string) => statusLabel(ASSET_STATUS, value);

  /** Derniers niveaux connus de la cascade : servent à savoir si l'utilisateur vient de les changer. */
  private readonly lastLevel = { site: '', localisation: '', zone: '', type: '' };

  constructor() {
    this.lastLevel.site = this.model().siteId;
    this.lastLevel.type = this.model().type;

    const siteId = computed(() => this.model().siteId);
    const localisationId = computed(() => this.model().localisationId);
    const zoneId = computed(() => this.model().zoneId);
    const type = computed(() => this.model().type);
    effect(() => this.onLevelChanged('site', siteId(), 'localisationId'));
    effect(() => this.onLevelChanged('localisation', localisationId(), 'zoneId'));
    effect(() => this.onLevelChanged('zone', zoneId(), 'emplacementId'));
    effect(() => this.onTypeChanged(type()));

    effect(() => {
      const loaded = this.transfer.value();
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

  /** Un retour n'a pas de responsable et ne vise que des entrepôts : on vide ce qui ne convient plus. */
  private onTypeChanged(value: string): void {
    untracked(() => {
      const previous = this.lastLevel.type;
      this.lastLevel.type = value;
      if (previous === value || previous === '' || value !== 'RETOUR') {
        return;
      }
      this.model.update((current) => ({ ...current, responsableId: '', emplacementId: '' }));
    });
  }

  private load(transfer: Transfer): void {
    const model = modelFromTransfer(transfer);
    // Les niveaux « connus » sont réglés avant la valeur : la cascade n'efface donc rien.
    this.lastLevel.site = model.siteId;
    this.lastLevel.localisation = model.localisationId;
    this.lastLevel.zone = model.zoneId;
    this.lastLevel.type = model.type;
    this.original.set(transfer);
    this.model.set(model);
    this.lines.set(linesFromTransfer(transfer));
    this.messages.set([]);
    this.conflict.set(false);
  }

  protected reloadAfterConflict(): void {
    this.transfer.reload();
  }

  protected addAsset(asset: AssetListItem): void {
    if (this.taken().has(asset.id) || this.lines().length >= MAX_LINES) {
      return;
    }
    this.lines.update((current) => [...current, lineFromAsset(asset)]);
  }

  protected removeLine(bienId: string): void {
    this.lines.update((current) => current.filter((line) => line.bienId !== bienId));
  }

  protected setObservation(bienId: string, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.lines.update((current) =>
      current.map((line) => (line.bienId === bienId ? { ...line, observation: value } : line)),
    );
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) {
      return;
    }
    this.saving.set(true);
    this.messages.set([]);
    this.conflict.set(false);
    try {
      const original = this.original();
      if (this.editing() && original) {
        await firstValueFrom(
          this.api.patch<Transfer>(
            `/transferts/${original.id}`,
            updatePayload(original, this.model(), this.lines()),
          ),
        );
        this.notifier.success(`Transfert ${original.reference} enregistré.`);
        await this.router.navigate(['/transferts', original.id]);
      } else {
        const created = await firstValueFrom(
          this.api.post<Transfer>('/transferts', createPayload(this.model(), this.lines())),
        );
        this.notifier.success(`Transfert ${created.reference} créé en brouillon.`);
        await this.router.navigate(['/transferts', created.id]);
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
    } else {
      this.messages.set(errorLines(error));
    }
    this.revealBanner();
  }

  /** Le bouton d'enregistrement est tout en bas : on ramène le message d'erreur à l'écran. */
  private revealBanner(): void {
    setTimeout(() => {
      (this.host.nativeElement as HTMLElement)
        .querySelector('.banner')
        ?.scrollIntoView({ block: 'center' });
    });
  }
}
