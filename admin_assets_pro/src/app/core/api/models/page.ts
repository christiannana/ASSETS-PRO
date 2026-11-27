export interface PageMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** Enveloppe des listes de l'API : `{ data, meta }`. */
export interface Page<T> {
  data: T[];
  meta: PageMeta;
}
