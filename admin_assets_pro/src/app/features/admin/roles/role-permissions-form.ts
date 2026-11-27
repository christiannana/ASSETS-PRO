import { Component, computed, inject, linkedSignal, resource } from '@angular/core';
import { MatCheckbox } from '@angular/material/checkbox';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../../core/api/api-client';
import { toApiError } from '../../../core/api/api-error';
import { Permission, Role } from '../../../core/api/models/admin';
import { DrawerForm } from '../../../core/ui/drawer-form';
import { injectDrawer } from '../../referentials/shared/form-utils';
import { MatrixRow, buildMatrix } from './permission-matrix';

const ADMIN_CODE = 'ADMIN';

/**
 * Matrice des permissions d'un rôle (`PUT /roles/:id/permissions`, remplacement complet).
 * Le rôle ADMIN a toujours toutes les permissions : la matrice reste en lecture seule.
 */
@Component({
  selector: 'app-role-permissions-form',
  imports: [DrawerForm, MatCheckbox],
  template: `
    <app-drawer-form
      [title]="'Permissions — ' + (ctx.item?.code ?? '')"
      [valid]="ready()"
      [saving]="ctx.saving()"
      [error]="ctx.error()"
      [readonly]="readonly()"
      (save)="save()"
      (cancel)="ctx.cancel()"
    >
      @if (loadError(); as message) {
        <p class="problem" role="alert">{{ message }}</p>
      } @else if (!ready()) {
        <p class="note" role="status">Chargement des permissions…</p>
      }
      @if (isAdmin) {
        <p class="note">Ce rôle a toujours toutes les permissions.</p>
      }

      @if (ready()) {
        <div class="scroll">
          <table class="matrix">
            <thead>
              <tr>
                <th scope="col" class="resource">Ressource</th>
                @for (column of matrix().columns; track column.action) {
                  <th scope="col">{{ column.label }}</th>
                }
                @if (!readonly()) {
                  <th scope="col">Tout</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (row of matrix().rows; track row.resource) {
                <tr>
                  <th scope="row" class="resource">{{ row.label }}</th>
                  @for (column of matrix().columns; track column.action) {
                    <td>
                      @if (row.cells[column.action]; as permission) {
                        <mat-checkbox
                          [checked]="selected().has(permission.id)"
                          [disabled]="readonly()"
                          [aria-label]="row.label + ' : ' + column.label"
                          (change)="toggle(permission.id, $event.checked)"
                        />
                      }
                    </td>
                  }
                  @if (!readonly()) {
                    <td>
                      <mat-checkbox
                        [checked]="rowAll(row)"
                        [indeterminate]="rowSome(row)"
                        [aria-label]="'Tout cocher : ' + row.label"
                        (change)="toggleRow(row, $event.checked)"
                      />
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </app-drawer-form>
  `,
  styles: `
    .note {
      margin: 0;
      color: #5b6b7c;
      font-size: 13px;
    }
    .problem {
      margin: 0;
      color: #a52640;
      font-size: 13px;
    }
    .scroll {
      overflow-x: auto;
    }
    .matrix {
      border-collapse: collapse;
      width: 100%;
      font-size: 13px;
    }
    .matrix th,
    .matrix td {
      padding: 0 6px;
      text-align: center;
      white-space: nowrap;
      border-bottom: 1px solid #eef2f6;
    }
    .matrix thead th {
      padding-bottom: 6px;
      font-weight: 600;
      color: #5b6b7c;
    }
    .matrix .resource {
      position: sticky;
      left: 0;
      background: #fff;
      text-align: left;
      font-weight: 500;
    }
  `,
})
export class RolePermissionsForm {
  private readonly api = inject(ApiClient);
  protected readonly ctx = injectDrawer<Role>();
  protected readonly isAdmin = this.ctx.item?.code === ADMIN_CODE;
  protected readonly readonly = computed(() => this.ctx.mode === 'view' || this.isAdmin);

  private readonly catalog = resource({
    loader: () => firstValueFrom(this.api.get<Permission[]>('/permissions')),
  });
  private readonly detail = resource({
    params: () => this.ctx.item?.id,
    loader: ({ params }) => firstValueFrom(this.api.get<Role>(`/roles/${params}`)),
  });

  protected readonly ready = computed(
    () => this.catalog.hasValue() && this.detail.hasValue() && !this.catalog.error() && !this.detail.error(),
  );
  protected readonly loadError = computed(() => {
    const error: unknown = this.catalog.error() ?? this.detail.error();
    return error ? toApiError(error).message : null;
  });

  protected readonly matrix = computed(() => buildMatrix(this.catalog.value() ?? []));
  protected readonly selected = linkedSignal<ReadonlySet<string>>(
    () => new Set((this.detail.value()?.permissions ?? []).map((permission) => permission.id)),
  );

  private idsOf(row: MatrixRow): string[] {
    return Object.values(row.cells).flatMap((permission) => (permission ? [permission.id] : []));
  }

  protected rowAll(row: MatrixRow): boolean {
    const ids = this.idsOf(row);
    return ids.length > 0 && ids.every((id) => this.selected().has(id));
  }

  protected rowSome(row: MatrixRow): boolean {
    const ids = this.idsOf(row);
    const count = ids.filter((id) => this.selected().has(id)).length;
    return count > 0 && count < ids.length;
  }

  protected toggle(id: string, checked: boolean): void {
    this.selected.update((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  protected toggleRow(row: MatrixRow, checked: boolean): void {
    this.selected.update((current) => {
      const next = new Set(current);
      for (const id of this.idsOf(row)) {
        if (checked) {
          next.add(id);
        } else {
          next.delete(id);
        }
      }
      return next;
    });
  }

  protected save(): void {
    const id = this.ctx.item?.id;
    const permissionIds = [...this.selected()];
    this.ctx.run(
      () => firstValueFrom(this.api.put(`/roles/${id}/permissions`, { permissionIds })),
      'Permissions du rôle enregistrées',
    );
  }
}
