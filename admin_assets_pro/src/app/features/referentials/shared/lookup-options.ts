import { computed, inject, resource } from '@angular/core';
import { LookupOption, LookupResource, LookupService } from '../../../core/api/lookups';

/**
 * Options d'une liste déroulante de parents (100 au plus). L'élément actuellement choisi
 * y figure toujours, même s'il dépasse les 100 premiers.
 */
export function lookupOptions(
  resourceName: LookupResource,
  current: () => string | null | undefined,
  filter: () => Record<string, string | undefined> = () => ({}),
) {
  const lookups = inject(LookupService);
  const loaded = resource({
    params: () => filter(),
    loader: ({ params }) => lookups.options(resourceName, params),
  });
  return computed<LookupOption[]>(() => {
    const list = loaded.value() ?? [];
    const id = current();
    if (id && !list.some((option) => option.value === id)) {
      return [...list, { value: id, label: lookups.labelOf(resourceName, id) || id }];
    }
    return list;
  });
}
