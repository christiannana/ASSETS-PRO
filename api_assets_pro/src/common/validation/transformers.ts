import { Transform } from 'class-transformer';

/** Trims and lower-cases an e-mail address (uniqueness is case-insensitive). */
export const NormalizeEmail = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  );

/** Trims a string; an empty result becomes null (to clear an optional column). */
export const TrimToNull = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') {
      return value;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  });

/** Trims a string. */
export const Trim = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/** `a,b` or a repeated query parameter becomes a list (a single value too). */
export const ToList = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) => {
    if (Array.isArray(value)) {
      return value as unknown[];
    }
    if (typeof value === 'string') {
      return value.split(',').filter((item) => item.length > 0);
    }
    return value;
  });

/** Converts the query-string values `true` / `false` into booleans. */
export const ToBoolean = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value;
  });
