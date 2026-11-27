import { Component, effect, inject, linkedSignal, resource, signal, untracked } from '@angular/core';
import { form } from '@angular/forms/signals';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../../core/api/api-client';
import { toApiError } from '../../../core/api/api-error';
import { LookupService } from '../../../core/api/lookups';
import { Service } from '../../../core/api/models/referentials';
import { DrawerForm } from '../../../core/ui/drawer-form';
import { SelectField } from '../../../core/ui/form-fields';
import { Icon } from '../../../core/ui/icon';
import { injectDrawer } from '../shared/form-utils';
import { lookupOptions } from '../shared/lookup-options';

interface Link {
  centreCoutId: string;
  principal: boolean;
}

/**
 * Remplace les centres de coûts d'un service (`PUT /services/:id/centres-couts`).
 * La liste reste cohérente : un seul centre principal dès qu'il y en a au moins un.
 */
@Component({
  selector: 'app-service-centres-form',
  imports: [DrawerForm, SelectField, MatButton, MatIconButton, MatRadioGroup, MatRadioButton, Icon],
  template: `
    <app-drawer-form
      [title]="'Centres de coûts — ' + (ctx.item?.code ?? '')"
      [valid]="!loading()"
      [saving]="ctx.saving()"
      [error]="ctx.error()"
      (save)="save()"
      (cancel)="ctx.cancel()"
    >
      @if (loadError()) {
        <p class="problem" role="alert">{{ loadError() }}</p>
      }
      <p class="intro">
        Choisissez les centres de coûts du service et celui qui est principal.
      </p>

      @if (links().length > 0) {
        <mat-radio-group class="links" aria-label="Centre de coûts principal" [value]="principal()">
          @for (link of links(); track link.centreCoutId) {
            <div class="link">
              <mat-radio-button [value]="link.centreCoutId" (change)="setPrincipal(link.centreCoutId)">
                <span class="name">{{ lookups.labelOf('centres-couts', link.centreCoutId) || link.centreCoutId }}</span>
                @if (link.principal) {
                  <span class="badge">Principal</span>
                }
              </mat-radio-button>
              <button
                mat-icon-button
                type="button"
                aria-label="Retirer ce centre de coûts"
                (click)="remove(link.centreCoutId)"
              >
                <app-icon name="close" />
              </button>
            </div>
          }
        </mat-radio-group>
      } @else if (!loading()) {
        <p class="empty">Aucun centre de coûts rattaché.</p>
      }

      <div class="add">
        <app-select-field
          class="grow"
          [field]="addForm.choice"
          label="Ajouter un centre de coûts"
          [options]="available()"
          emptyLabel="Choisir…"
        />
        <button mat-stroked-button type="button" [disabled]="model().choice === ''" (click)="add()">Ajouter</button>
      </div>
    </app-drawer-form>
  `,
  styles: `
    .intro,
    .empty {
      margin: 0;
      color: #5b6b7c;
      font-size: 13px;
    }
    .problem {
      margin: 0;
      color: #a52640;
      font-size: 13px;
    }
    .links {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .link {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border: 1px solid #e4eaf1;
      border-radius: 8px;
      padding: 0 4px 0 8px;
    }
    .badge {
      margin-left: 8px;
      padding: 1px 8px;
      border-radius: 10px;
      background: #e3effa;
      color: #0f6cbd;
      font-size: 11px;
      font-weight: 600;
    }
    .add {
      display: flex;
      align-items: flex-start;
      gap: 8px;
    }
    .grow {
      flex: 1;
    }
    .add button {
      margin-top: 8px;
    }
  `,
})
export class ServiceCentresForm {
  private readonly api = inject(ApiClient);
  protected readonly lookups = inject(LookupService);
  protected readonly ctx = injectDrawer<Service>();

  private readonly loaded = resource({
    params: () => this.ctx.item?.id,
    loader: ({ params }) => firstValueFrom(this.api.get<Service>(`/services/${params}`)),
  });

  protected readonly loading = this.loaded.isLoading;
  protected readonly loadError = () => {
    const error: unknown = this.loaded.error();
    return error ? toApiError(error).message : null;
  };

  protected readonly links = linkedSignal<Link[]>(() =>
    (this.loaded.value()?.centresCouts ?? []).map((link) => ({ ...link })),
  );
  protected readonly principal = () => this.links().find((link) => link.principal)?.centreCoutId ?? null;

  protected readonly model = signal({ choice: '' });
  protected readonly addForm = form(this.model);
  private readonly all = lookupOptions('centres-couts', () => undefined);
  protected readonly available = () =>
    this.all().filter((option) => !this.links().some((link) => link.centreCoutId === option.value));

  constructor() {
    effect(() => {
      const ids = this.links().map((link) => link.centreCoutId);
      untracked(() => void this.lookups.ensure('centres-couts', ids));
    });
  }

  protected add(): void {
    const id = this.model().choice;
    if (id === '') {
      return;
    }
    this.links.update((list) => [...list, { centreCoutId: id, principal: list.length === 0 }]);
    this.model.set({ choice: '' });
  }

  protected remove(id: string): void {
    this.links.update((list) => {
      const rest = list.filter((link) => link.centreCoutId !== id);
      if (rest.length > 0 && !rest.some((link) => link.principal)) {
        rest[0] = { ...rest[0], principal: true };
      }
      return rest;
    });
  }

  protected setPrincipal(id: string): void {
    this.links.update((list) => list.map((link) => ({ ...link, principal: link.centreCoutId === id })));
  }

  protected save(): void {
    const centres = this.links().map(({ centreCoutId, principal }) => ({ centreCoutId, principal }));
    const id = this.ctx.item?.id;
    this.ctx.run(
      () => firstValueFrom(this.api.put(`/services/${id}/centres-couts`, { centres })),
      'Centres de coûts du service enregistrés',
    );
  }
}
