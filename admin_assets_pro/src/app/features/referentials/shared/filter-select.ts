import { Component, computed, inject, input, output, resource } from '@angular/core';
import { LookupService } from '../../../core/api/lookups';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { Option } from '../../../core/ui/form-fields';
import { FilterDef, FilterValues } from './referential-config';

/** Filtre déroulant d'une liste. Ses options peuvent dépendre d'autres filtres. */
@Component({
  selector: 'app-filter-select',
  imports: [MatFormField, MatLabel, MatSelect, MatOption],
  template: `
    <mat-form-field appearance="outline" subscriptSizing="dynamic">
      <mat-label>{{ def().label }}</mat-label>
      <mat-select [value]="current()" (selectionChange)="changed.emit($event.value)">
        <mat-option value="">{{ def().emptyLabel ?? 'Tous' }}</mat-option>
        @for (option of options(); track option.value) {
          <mat-option [value]="option.value">{{ option.label }}</mat-option>
        }
      </mat-select>
    </mat-form-field>
  `,
  styles: `
    mat-form-field {
      width: 190px;
    }
  `,
})
export class FilterSelect {
  readonly def = input.required<FilterDef>();
  readonly values = input.required<FilterValues>();
  readonly changed = output<string>();

  private readonly lookups = inject(LookupService);

  protected readonly current = computed(() => this.values()[this.def().key] ?? '');

  /** Seuls les filtres dont dépendent ces options déclenchent un rechargement. */
  private readonly dependencies = computed(() => {
    const values = this.values();
    return (this.def().resetOn ?? []).map((key) => values[key] ?? '').join('|');
  });

  private readonly loaded = resource({
    params: () => ({ def: this.def(), dependencies: this.dependencies() }),
    loader: async ({ params }): Promise<Option[]> => {
      const source = params.def.options;
      return typeof source === 'function' ? source(this.values(), this.lookups) : source;
    },
  });

  protected readonly options = computed<Option[]>(() => this.loaded.value() ?? []);
}
