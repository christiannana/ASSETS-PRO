import { Component, computed, inject, input, output, resource, signal } from '@angular/core';
import {
  MatAutocomplete,
  MatAutocompleteSelectedEvent,
  MatAutocompleteTrigger,
} from '@angular/material/autocomplete';
import { MatFormField, MatLabel, MatPrefix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption } from '@angular/material/core';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { AssetListItem } from '../../core/api/models/assets';
import { Page } from '../../core/api/models/page';
import { Icon } from '../../core/ui/icon';
import { ASSET_STATUS, isTerminalStatus, statusLabel } from '../../core/ui/labels';
import { placeLabel } from './transfer-form-model';

const SEARCH_DELAY_MS = 300;
const MIN_CHARACTERS = 2;
const RESULTS = 20;

/** Recherche de biens à ajouter à un transfert : saisie → liste de 20 résultats → un clic ajoute. */
@Component({
  selector: 'app-transfer-asset-picker',
  imports: [
    MatFormField,
    MatLabel,
    MatPrefix,
    MatInput,
    MatAutocomplete,
    MatAutocompleteTrigger,
    MatOption,
    Icon,
  ],
  templateUrl: './transfer-asset-picker.html',
  styleUrl: './transfer-asset-picker.css',
})
export class TransferAssetPicker {
  /** Identifiants des biens déjà dans le brouillon : non sélectionnables une seconde fois. */
  readonly taken = input.required<ReadonlySet<string>>();
  /** Vrai quand la limite de biens est atteinte. */
  readonly full = input(false);
  readonly picked = output<AssetListItem>();

  private readonly api = inject(ApiClient);

  protected readonly text = signal('');
  private readonly term = signal('');
  private timer: ReturnType<typeof setTimeout> | undefined;

  protected readonly results = resource({
    params: () => (this.term().length >= MIN_CHARACTERS ? this.term() : null),
    loader: async ({ params }) =>
      (
        await firstValueFrom(
          this.api.get<Page<AssetListItem>>('/biens', {
            search: params,
            limit: RESULTS,
            sort: 'codeBien:asc',
          }),
        )
      ).data,
  });
  protected readonly options = computed(() =>
    (this.results.value() ?? []).map((asset) => {
      const alreadyThere = this.taken().has(asset.id);
      const gone = isTerminalStatus(asset.statut);
      return {
        asset,
        disabled: alreadyThere || gone,
        note: alreadyThere
          ? 'Déjà ajouté'
          : gone
            ? 'Sorti du patrimoine'
            : statusLabel(ASSET_STATUS, asset.statut).label,
        place: placeLabel(asset.emplacement),
      };
    }),
  );
  protected readonly errorLine = computed(() => {
    const error: unknown = this.results.error();
    return error ? toApiError(error).message : null;
  });
  protected readonly searching = computed(() => this.term().length >= MIN_CHARACTERS);

  /** Le champ reste vide après un choix : on ajoute puis on repart d'une saisie neuve. */
  protected readonly blank = (): string => '';

  protected onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.text.set(value);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.term.set(value.trim()), SEARCH_DELAY_MS);
  }

  protected onSelected(event: MatAutocompleteSelectedEvent): void {
    const asset = event.option.value as AssetListItem;
    this.text.set('');
    this.term.set('');
    this.picked.emit(asset);
  }
}
