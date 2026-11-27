import { StatusLabel, statusLabel } from '../../../core/ui/labels';
import { Option } from '../../../core/ui/form-fields';
import { Cell } from './referential-config';

/** Texte, ou un tiret discret quand la valeur est absente. */
export function textCell(value: string | number | null | undefined): Cell {
  return value === null || value === undefined || value === ''
    ? { text: '—', muted: true }
    : { text: String(value) };
}

export function tagCell(table: Record<string, StatusLabel>, value: string): Cell {
  return { tag: statusLabel(table, value) };
}

export const ACTIVE_OPTIONS: Option[] = [
  { value: 'true', label: 'Actifs' },
  { value: 'false', label: 'Inactifs' },
];
