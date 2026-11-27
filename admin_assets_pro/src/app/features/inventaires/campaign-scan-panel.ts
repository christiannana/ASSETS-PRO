import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { disabled, form, validate } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { LineStatus, ScanResult } from '../../core/api/models/inventories';
import { errorLines } from '../../core/ui/api-messages';
import { formatDateTime } from '../../core/ui/date-format';
import { SelectField, TextField } from '../../core/ui/form-fields';
import { Icon } from '../../core/ui/icon';
import {
  ASSET_CONDITION,
  ASSET_STATUS,
  LINE_STATUS,
  optionsOf,
  SCAN_WARNING,
  statusLabel,
} from '../../core/ui/labels';
import { StatusTag } from '../../core/ui/status-tag';
import { lookupOptions } from '../referentials/shared/lookup-options';

const MAX_CODE = 255;
const MAX_COMMENT = 2000;
const MAX_HISTORY = 10;
const PHOTO_TYPES = ['image/jpeg', 'image/png'];

/** Résultat d'un scan, avec le lieu choisi au moment du scan : sert à l'affichage et à l'historique. */
interface ScanOutcome {
  result: ScanResult;
  code: string;
  place: string;
}

/** Ce que veut dire chaque statut de ligne pour la personne qui scanne. */
function explain(outcome: ScanOutcome): string {
  const { result, place } = outcome;
  const expected = result.bien?.emplacementTheorique?.nom;
  const status: LineStatus = result.ligne.statutLigne;
  switch (status) {
    case 'TROUVE':
      return `Le bien est bien à cet endroit (${place}).`;
    case 'DEPLACE':
      return `Le bien est enregistré ailleurs${expected ? ` (${expected})` : ''} : il a été trouvé à « ${place} ». L’écart reste à valider puis à appliquer.`;
    case 'ETAT_DIFFERENT':
      return `Le bien est au bon endroit, mais son état diffère de celui enregistré${result.bien ? ` (${statusLabel(ASSET_CONDITION, result.bien.etatActuel).label})` : ''}.`;
    case 'SURPLUS':
      return 'Ce code ne correspond à aucun bien attendu : il est enregistré en surplus.';
    default:
      return 'Scan enregistré.';
  }
}

/**
 * Panneau « Scanner » : un agent peut travailler depuis l'administration. Le lieu choisi reste
 * en place d'un scan à l'autre (on scanne souvent plusieurs biens au même endroit) ; le code
 * est vidé et reprend le focus. Le résultat s'affiche juste sous le formulaire.
 */
@Component({
  selector: 'app-campaign-scan-panel',
  imports: [MatButton, Icon, StatusTag, TextField, SelectField],
  templateUrl: './campaign-scan-panel.html',
  styleUrl: './campaign-scan-panel.css',
})
export class CampaignScanPanel {
  readonly campaignId = input.required<string>();
  /** Émis après un scan accepté : la fiche recharge ses chiffres. */
  readonly scanned = output<void>();

  private readonly api = inject(ApiClient);
  private readonly host = inject(ElementRef);

  protected readonly model = signal({
    code: '',
    siteId: '',
    localisationId: '',
    zoneId: '',
    emplacementId: '',
    etat: '',
    commentaire: '',
  });
  protected readonly scanForm = form(this.model, (path) => {
    validate(path.code, ({ value }) => {
      if (value().trim() === '') {
        return { kind: 'required', message: 'Le code est requis.' };
      }
      return value().length > MAX_CODE
        ? { kind: 'maxLength', message: `${MAX_CODE} caractères au plus.` }
        : null;
    });
    validate(path.commentaire, ({ value }) =>
      value().length > MAX_COMMENT
        ? { kind: 'maxLength', message: `${MAX_COMMENT} caractères au plus.` }
        : null,
    );
    disabled(path.localisationId, ({ valueOf }) => valueOf(path.siteId) === '');
    disabled(path.zoneId, ({ valueOf }) => valueOf(path.localisationId) === '');
    disabled(path.emplacementId, ({ valueOf }) => valueOf(path.zoneId) === '');
  });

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
  protected readonly conditions = optionsOf(ASSET_CONDITION);

  protected readonly photo = signal<File | null>(null);
  protected readonly photoError = signal('');
  protected readonly pending = signal(false);
  protected readonly lines = signal<string[]>([]);
  protected readonly last = signal<ScanOutcome | null>(null);
  protected readonly history = signal<ScanOutcome[]>([]);

  protected readonly canScan = computed(
    () => this.scanForm().valid() && this.model().emplacementId !== '' && !this.pending(),
  );
  protected readonly lastText = computed(() => {
    const outcome = this.last();
    return outcome ? explain(outcome) : '';
  });
  protected readonly lastWarnings = computed(
    () => this.last()?.result.avertissements.map((code) => SCAN_WARNING[code] ?? code) ?? [],
  );

  protected readonly lineStatus = (value: string) => statusLabel(LINE_STATUS, value);
  protected readonly assetStatus = (value: string) => statusLabel(ASSET_STATUS, value);
  protected readonly condition = (value: string) => statusLabel(ASSET_CONDITION, value);
  protected readonly date = formatDateTime;

  private readonly lastLevel = { site: '', localisation: '', zone: '' };

  constructor() {
    const siteId = computed(() => this.model().siteId);
    const localisationId = computed(() => this.model().localisationId);
    const zoneId = computed(() => this.model().zoneId);
    effect(() => this.onLevelChanged('site', siteId(), 'localisationId'));
    effect(() => this.onLevelChanged('localisation', localisationId(), 'zoneId'));
    effect(() => this.onLevelChanged('zone', zoneId(), 'emplacementId'));
    setTimeout(() => this.focusCode());
  }

  private onLevelChanged(
    level: 'site' | 'localisation' | 'zone',
    value: string,
    child: 'localisationId' | 'zoneId' | 'emplacementId',
  ): void {
    untracked(() => {
      if (this.lastLevel[level] !== value) {
        this.lastLevel[level] = value;
        this.model.update((current) => ({ ...current, [child]: '' }));
      }
    });
  }

  protected pickPhoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.photoError.set('');
    if (file && !PHOTO_TYPES.includes(file.type)) {
      this.photoError.set('La photo doit être une image JPEG ou PNG.');
      input.value = '';
      this.photo.set(null);
      return;
    }
    this.photo.set(file);
  }

  protected clearPhoto(input: HTMLInputElement): void {
    input.value = '';
    this.photo.set(null);
    this.photoError.set('');
  }

  protected async submit(): Promise<void> {
    if (!this.canScan()) {
      return;
    }
    this.pending.set(true);
    this.lines.set([]);
    const current = this.model();
    const code = current.code.trim();
    const comment = current.commentaire.trim();
    const place =
      this.emplacements().find((option) => option.value === current.emplacementId)?.label ?? '';
    const path = `/campagnes-inventaire/${this.campaignId()}/scans`;
    try {
      const file = this.photo();
      let result: ScanResult;
      if (file) {
        const body = new FormData();
        body.append('codeBarre', code);
        body.append('emplacementConstateId', current.emplacementId);
        if (current.etat !== '') {
          body.append('etatConstate', current.etat);
        }
        if (comment !== '') {
          body.append('commentaire', comment);
        }
        body.append('photo', file, file.name);
        result = await firstValueFrom(this.api.postForm<ScanResult>(path, body));
      } else {
        result = await firstValueFrom(
          this.api.post<ScanResult>(path, {
            codeBarre: code,
            emplacementConstateId: current.emplacementId,
            ...(current.etat !== '' ? { etatConstate: current.etat } : {}),
            ...(comment !== '' ? { commentaire: comment } : {}),
          }),
        );
      }
      const outcome: ScanOutcome = { result, code, place };
      this.last.set(outcome);
      this.history.update((list) => [outcome, ...list].slice(0, MAX_HISTORY));
      // Le lieu reste ; le reste est prêt pour le bien suivant.
      this.model.update((value) => ({ ...value, code: '', etat: '', commentaire: '' }));
      this.photo.set(null);
      const fileInput = (this.host.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
        'input[type="file"]',
      );
      if (fileInput) {
        fileInput.value = '';
      }
      this.scanned.emit();
      setTimeout(() => this.focusCode());
    } catch (error) {
      // Un 403 (agent hors zone) garde son message : ce n'est pas une erreur générique.
      this.last.set(null);
      this.lines.set(errorLines(toApiError(error)));
    } finally {
      this.pending.set(false);
    }
  }

  private focusCode(): void {
    (this.host.nativeElement as HTMLElement)
      .querySelector<HTMLInputElement>('.code-field input')
      ?.focus();
  }
}
