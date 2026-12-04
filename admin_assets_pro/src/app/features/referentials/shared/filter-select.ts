import { Component, computed, inject, input, output, resource } from '@angular/core';
import { LookupService } from '../../../core/api/lookups';
import { Option } from '../../../core/ui/form-fields';
import { FilterDef, FilterValues } from './referential-config';

/** Filtre déroulant d'une liste. Ses options peuvent dépendre d'autres filtres. */
@Component({
  selector: 'app-filter-select',
  template: `
    <label class="filter">
      <span>{{ def().label }}</span>
      <select [value]="current()" (change)="onChange($event)">
        <option value="">{{ def().emptyLabel ?? 'Tous' }}</option>
        @for (option of options(); track option.value) {
          <option [value]="option.value">{{ option.label }}</option>
        }
      </select>
    </label>
  `,
  styles: `
    .filter {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
      color: #5c6b7a;
      font-size: 11px;
      font-weight: 700;
    }
    select {
      box-sizing: border-box;
      width: 100%;
      height: 28px;
      padding: 0 8px;
      border: 1px solid #d5dee8;
      border-radius: 6px;
      background: #eef2f6;
      color: #000;
      font: inherit;
      font-size: 12px;
      font-weight: 700;
    }
    select:focus {
      border-color: #0f6cbd;
      outline: 2px solid rgba(15, 108, 189, 0.18);
      outline-offset: 0;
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

  protected onChange(event: Event): void {
    this.changed.emit((event.target as HTMLSelectElement).value);
  }
}
