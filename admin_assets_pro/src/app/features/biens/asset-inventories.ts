import { Component, computed, inject, input, linkedSignal, resource } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../core/api/api-client';
import { toApiError } from '../../core/api/api-error';
import { Asset } from '../../core/api/models/assets';
import { InventoryEntry } from '../../core/api/models/inventories';
import { Page } from '../../core/api/models/page';
import { Icon } from '../../core/ui/icon';
import { InventoryTable } from '../inventaires/inventory-table';

/** Onglet « Inventaires » : constats du bien, `GET /biens/:id/inventaires`. */
@Component({
  selector: 'app-asset-inventories',
  imports: [MatButton, Icon, InventoryTable],
  templateUrl: './asset-inventories.html',
  styleUrl: './asset-inventories.css',
})
export class AssetInventories {
  readonly asset = input.required<Asset>();

  private readonly api = inject(ApiClient);

  protected readonly history = resource({
    params: () => this.asset().id,
    loader: ({ params }) =>
      firstValueFrom(this.api.get<Page<InventoryEntry>>(`/biens/${params}/inventaires`)),
  });

  protected readonly page = linkedSignal<Page<InventoryEntry> | undefined, Page<InventoryEntry> | undefined>({
    source: () => this.history.value(),
    computation: (value, previous) => value ?? previous?.value,
  });
  protected readonly rows = computed(() => this.page()?.data ?? []);
  protected readonly truncated = computed(() => {
    const page = this.page();
    return page !== undefined && page.meta.total > page.data.length;
  });
  protected readonly errorLine = computed(() => {
    const error: unknown = this.history.error();
    return error ? toApiError(error).message : null;
  });
}
