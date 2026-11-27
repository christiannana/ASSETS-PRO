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
import { LookupService } from '../../core/api/lookups';
import { Campaign } from '../../core/api/models/inventories';
import { SessionStore } from '../../core/auth/session-store';
import { errorLines } from '../../core/ui/api-messages';
import { toIsoDate } from '../../core/ui/date-format';
import { DateField, SelectField, TextField } from '../../core/ui/form-fields';
import { Icon } from '../../core/ui/icon';
import { CAMPAIGN_ROLE, optionsOf, statusLabel } from '../../core/ui/labels';
import { Notifier } from '../../core/ui/notifier';
import { PageHeader } from '../../core/ui/page-header';
import { requiredText } from '../referentials/shared/form-utils';
import { lookupOptions } from '../referentials/shared/lookup-options';
import {
  agentKey,
  AgentLine,
  agentPayload,
  agentsChanged,
  agentsFromCampaign,
  CampaignFormModel,
  createPayload,
  emptyCampaignModel,
  headerPatch,
  MAX_AGENTS,
  MAX_DESCRIPTION,
  MAX_LIBELLE,
  MAX_SCOPES,
  modelFromCampaign,
  scopeKey,
  ScopeLine,
  scopePayload,
  scopesChanged,
  scopesFromCampaign,
} from './campaign-form-model';
import { canEditAgents, canEditIdentity, canEditScopes, isEditable } from './campaign-rules';

/**
 * Création (`/inventaires/nouveau`) et modification (`/inventaires/:id/modifier`) d'une campagne :
 * identité, périmètre et agents sur une seule page. Une campagne en cours n'accepte que
 * la description, la date de fin, le responsable et les agents.
 */
@Component({
  selector: 'app-campaign-form-page',
  imports: [
    MatButton,
    MatIconButton,
    MatTooltip,
    RouterLink,
    PageHeader,
    Icon,
    TextField,
    SelectField,
    DateField,
  ],
  templateUrl: './campaign-form-page.html',
  styleUrl: './campaign-form-page.css',
})
export class CampaignFormPage {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly notifier = inject(Notifier);
  private readonly lookups = inject(LookupService);
  private readonly host = inject(ElementRef);
  protected readonly session = inject(SessionStore);

  private readonly id = toSignal(this.route.paramMap.pipe(map((params) => params.get('id'))), {
    initialValue: this.route.snapshot.paramMap.get('id'),
  });
  protected readonly editing = computed(() => this.id() !== null);

  protected readonly maxScopes = MAX_SCOPES;
  protected readonly maxAgents = MAX_AGENTS;
  protected readonly roleOptions = optionsOf(CAMPAIGN_ROLE);
  protected readonly role = (value: string) => statusLabel(CAMPAIGN_ROLE, value);

  protected readonly original = signal<Campaign | null>(null);

  protected readonly identityLocked = computed(() => {
    const campaign = this.original();
    return campaign !== null && !canEditIdentity(campaign.statut);
  });
  protected readonly scopesLocked = computed(() => {
    const campaign = this.original();
    return campaign !== null && !canEditScopes(campaign.statut);
  });
  protected readonly agentsLocked = computed(() => {
    const campaign = this.original();
    return campaign !== null && !canEditAgents(campaign.statut);
  });
  protected readonly notEditable = computed(() => {
    const campaign = this.original();
    return campaign !== null && !isEditable(campaign.statut);
  });

  protected readonly model = signal<CampaignFormModel>(
    emptyCampaignModel(this.session.me()?.id ?? ''),
  );
  protected readonly campaignForm = form(this.model, (path) => {
    requiredText(path.libelle, 'Le libellé est requis.');
    validate(path.libelle, ({ value }) =>
      value().length > MAX_LIBELLE
        ? { kind: 'maxLength', message: `Le libellé est limité à ${MAX_LIBELLE} caractères.` }
        : null,
    );
    validate(path.description, ({ value }) =>
      value().length > MAX_DESCRIPTION
        ? {
            kind: 'maxLength',
            message: `La description est limitée à ${MAX_DESCRIPTION} caractères.`,
          }
        : null,
    );
    validate(path.dateDebut, ({ value }) =>
      value() === null ? { kind: 'required', message: 'La date de début est requise.' } : null,
    );
    validate(path.dateFin, ({ value, valueOf }) => {
      const end = value();
      if (end === null) {
        return { kind: 'required', message: 'La date de fin est requise.' };
      }
      const start = valueOf(path.dateDebut);
      return start !== null && toIsoDate(end) < toIsoDate(start)
        ? { kind: 'range', message: 'La date de fin ne peut pas précéder la date de début.' }
        : null;
    });
    validate(path.responsableId, ({ value }) =>
      value() === '' ? { kind: 'required', message: 'Le responsable est requis.' } : null,
    );
    disabled(path.libelle, () => this.identityLocked());
    disabled(path.dateDebut, () => this.identityLocked());
  });

  /** Les périmètres et les agents sont des tableaux : de simples signaux, pas des champs de formulaire. */
  protected readonly scopes = signal<ScopeLine[]>([]);
  protected readonly agents = signal<AgentLine[]>([]);

  protected readonly scopeDraft = signal({ siteId: '', localisationId: '', zoneId: '' });
  protected readonly scopeForm = form(this.scopeDraft, (path) => {
    disabled(path.localisationId, ({ valueOf }) => valueOf(path.siteId) === '');
    disabled(path.zoneId, ({ valueOf }) => valueOf(path.localisationId) === '');
  });
  protected readonly agentDraft = signal({ userId: '', roleCampagne: 'AGENT', zoneId: '' });
  protected readonly agentForm = form(this.agentDraft);
  protected readonly scopeNote = signal('');
  protected readonly agentNote = signal('');

  protected readonly saving = signal(false);
  protected readonly messages = signal<string[]>([]);
  /** 409 `CONFLIT_VERSION` : quelqu'un d'autre a modifié la campagne depuis l'ouverture de la page. */
  protected readonly conflict = signal(false);

  protected readonly campaign = resource({
    params: () => this.id(),
    loader: ({ params }) =>
      params
        ? firstValueFrom(this.api.get<Campaign>(`/campagnes-inventaire/${params}`))
        : Promise.resolve(null),
  });
  protected readonly loadError = computed(() => {
    const error: unknown = this.campaign.error();
    return error ? toApiError(error).message : null;
  });

  protected readonly responsables = lookupOptions(
    'users',
    () => this.model().responsableId,
    () => ({ actif: 'true' }),
  );
  protected readonly users = lookupOptions(
    'users',
    () => this.agentDraft().userId,
    () => ({ actif: 'true' }),
  );
  protected readonly sites = lookupOptions('sites', () => this.scopeDraft().siteId);
  protected readonly localisations = lookupOptions(
    'localisations',
    () => this.scopeDraft().localisationId,
    () => ({ siteId: this.scopeDraft().siteId || undefined }),
  );
  protected readonly zones = lookupOptions(
    'zones',
    () => this.scopeDraft().zoneId,
    () => ({ localisationId: this.scopeDraft().localisationId || undefined }),
  );

  /** Zones qu'un agent peut couvrir : celles des sites du périmètre (l'API vérifie le détail). */
  private readonly perimeterSites = computed(() =>
    [...new Set(this.scopes().map((line) => line.siteId))].sort().join(','),
  );
  protected readonly agentZoneList = resource({
    params: () => this.perimeterSites(),
    loader: async ({ params }) => {
      const siteIds = params === '' ? [] : params.split(',');
      const lists = await Promise.all(
        siteIds.map((siteId) => this.lookups.options('zones', { siteId })),
      );
      const seen = new Map(lists.flat().map((option) => [option.value, option]));
      return [...seen.values()];
    },
  });
  protected readonly agentZones = computed(() => {
    const options = this.agentZoneList.value() ?? [];
    const current = this.agentDraft().zoneId;
    return current !== '' && !options.some((option) => option.value === current)
      ? [...options, { value: current, label: this.lookups.labelOf('zones', current) || current }]
      : options;
  });

  protected readonly headerChanged = computed(() => {
    const campaign = this.original();
    return campaign !== null && headerPatch(campaign, this.model()) !== null;
  });
  protected readonly scopesDirty = computed(() => {
    const campaign = this.original();
    return (
      campaign !== null &&
      !this.scopesLocked() &&
      scopesChanged(scopesFromCampaign(campaign), this.scopes())
    );
  });
  protected readonly agentsDirty = computed(() => {
    const campaign = this.original();
    return (
      campaign !== null &&
      !this.agentsLocked() &&
      agentsChanged(agentsFromCampaign(campaign), this.agents())
    );
  });

  protected readonly canSave = computed(
    () =>
      this.campaignForm().valid() &&
      !this.saving() &&
      !this.notEditable() &&
      (!this.editing() ||
        (this.original() !== null &&
          (this.headerChanged() || this.scopesDirty() || this.agentsDirty()))),
  );

  protected readonly backLink = computed(() =>
    this.editing() ? ['/inventaires', this.id() ?? ''] : ['/inventaires'],
  );
  protected readonly title = computed(() => {
    const campaign = this.original();
    return this.editing() ? `Modifier ${campaign?.code ?? 'la campagne'}` : 'Nouvelle campagne';
  });

  /** Derniers niveaux connus de la cascade du périmètre : servent à repérer un changement de l'utilisateur. */
  private readonly lastLevel = { site: '', localisation: '' };

  constructor() {
    const siteId = computed(() => this.scopeDraft().siteId);
    const localisationId = computed(() => this.scopeDraft().localisationId);
    effect(() => {
      const value = siteId();
      untracked(() => {
        if (this.lastLevel.site !== value) {
          this.lastLevel.site = value;
          this.scopeDraft.update((draft) => ({ ...draft, localisationId: '', zoneId: '' }));
        }
      });
    });
    effect(() => {
      const value = localisationId();
      untracked(() => {
        if (this.lastLevel.localisation !== value) {
          this.lastLevel.localisation = value;
          this.scopeDraft.update((draft) => ({ ...draft, zoneId: '' }));
        }
      });
    });
    effect(() => {
      const loaded = this.campaign.value();
      if (loaded) {
        untracked(() => this.load(loaded));
      }
    });
  }

  private load(campaign: Campaign): void {
    this.original.set(campaign);
    this.model.set(modelFromCampaign(campaign));
    this.scopes.set(scopesFromCampaign(campaign));
    this.agents.set(agentsFromCampaign(campaign));
    this.messages.set([]);
    this.conflict.set(false);
  }

  protected reloadAfterConflict(): void {
    this.campaign.reload();
  }

  // ------------------------------------------------------------ périmètre

  protected addScope(): void {
    this.scopeNote.set('');
    const draft = this.scopeDraft();
    if (draft.siteId === '' || this.scopes().length >= MAX_SCOPES) {
      return;
    }
    const label = [
      this.sites().find((option) => option.value === draft.siteId)?.label,
      draft.localisationId !== ''
        ? this.localisations().find((option) => option.value === draft.localisationId)?.label
        : undefined,
      draft.zoneId !== ''
        ? this.zones().find((option) => option.value === draft.zoneId)?.label
        : undefined,
    ]
      .filter((part): part is string => part !== undefined)
      .join(' › ');
    const line: ScopeLine = { ...draft, label };
    if (this.scopes().some((existing) => scopeKey(existing) === scopeKey(line))) {
      this.scopeNote.set('Cet élément est déjà dans le périmètre.');
      return;
    }
    this.scopes.update((current) => [...current, line]);
    this.scopeDraft.set({ siteId: '', localisationId: '', zoneId: '' });
  }

  protected removeScope(line: ScopeLine): void {
    this.scopes.update((current) => current.filter((item) => scopeKey(item) !== scopeKey(line)));
    this.scopeNote.set('');
  }

  // --------------------------------------------------------------- agents

  protected addAgent(): void {
    this.agentNote.set('');
    const draft = this.agentDraft();
    if (draft.userId === '' || this.agents().length >= MAX_AGENTS) {
      return;
    }
    const role = draft.roleCampagne === 'SUPERVISEUR' ? 'SUPERVISEUR' : 'AGENT';
    const line: AgentLine = {
      userId: draft.userId,
      roleCampagne: role,
      zoneId: draft.zoneId,
      userLabel:
        this.users().find((option) => option.value === draft.userId)?.label ?? draft.userId,
      zoneLabel:
        draft.zoneId === ''
          ? ''
          : (this.agentZones().find((option) => option.value === draft.zoneId)?.label ??
            draft.zoneId),
    };
    if (this.agents().some((existing) => agentKey(existing) === agentKey(line))) {
      this.agentNote.set('Cet agent est déjà affecté à cette zone.');
      return;
    }
    this.agents.update((current) => [...current, line]);
    this.agentDraft.set({ userId: '', roleCampagne: draft.roleCampagne, zoneId: '' });
  }

  protected removeAgent(line: AgentLine): void {
    this.agents.update((current) => current.filter((item) => agentKey(item) !== agentKey(line)));
    this.agentNote.set('');
  }

  // ----------------------------------------------------------- enregistrement

  protected async save(): Promise<void> {
    if (!this.canSave()) {
      return;
    }
    this.saving.set(true);
    this.messages.set([]);
    this.conflict.set(false);
    const original = this.original();
    try {
      if (this.editing() && original) {
        await this.saveEdit(original);
        this.notifier.success(`Campagne ${original.code} enregistrée.`);
        await this.router.navigate(['/inventaires', original.id]);
      } else {
        const created = await firstValueFrom(
          this.api.post<Campaign>(
            '/campagnes-inventaire',
            createPayload(this.model(), this.scopes(), this.agents()),
          ),
        );
        this.notifier.success(`Campagne ${created.code} créée.`);
        await this.router.navigate(['/inventaires', created.id]);
      }
    } catch (error) {
      this.onSaveError(toApiError(error));
    } finally {
      this.saving.set(false);
    }
  }

  /**
   * L'en-tête, le périmètre et les agents sont trois appels. Chaque étape réussie met à jour
   * `original` : une nouvelle tentative ne renvoie que ce qui reste à enregistrer.
   * Changer à la fois le périmètre et les agents peut exiger l'ordre inverse (une zone retirée du
   * périmètre ne doit plus avoir d'agent) : l'API le signale par `ZONE_HORS_PERIMETRE`.
   */
  private async saveEdit(start: Campaign): Promise<void> {
    let current = start;
    const patch = headerPatch(current, this.model());
    if (patch) {
      current = await firstValueFrom(
        this.api.patch<Campaign>(`/campagnes-inventaire/${current.id}`, patch),
      );
      this.original.set(current);
    }
    const putScopes = async (): Promise<void> => {
      current = await firstValueFrom(
        this.api.put<Campaign>(`/campagnes-inventaire/${current.id}/perimetres`, {
          perimetres: scopePayload(this.scopes()),
        }),
      );
      this.original.set(current);
    };
    const putAgents = async (): Promise<void> => {
      current = await firstValueFrom(
        this.api.put<Campaign>(`/campagnes-inventaire/${current.id}/agents`, {
          agents: agentPayload(this.agents()),
        }),
      );
      this.original.set(current);
    };
    const scopesToSave = this.scopesDirty();
    const agentsToSave = this.agentsDirty();
    if (scopesToSave && agentsToSave) {
      try {
        await putScopes();
      } catch (error) {
        if (toApiError(error).code !== 'ZONE_HORS_PERIMETRE') {
          throw error;
        }
        await putAgents();
        await putScopes();
        return;
      }
      await putAgents();
    } else if (scopesToSave) {
      await putScopes();
    } else if (agentsToSave) {
      await putAgents();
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
