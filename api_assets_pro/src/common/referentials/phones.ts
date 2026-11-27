import { Transform } from 'class-transformer';

/** Drops spaces and dots so `6 99.00.11.22` and `699001122` are the same number. */
export function normalizePhone(value: string): string {
  return value.replace(/[ .\u00A0]/g, '');
}

export const NormalizePhone = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizePhone(value) : value,
  );
