import { Supplier } from './entities/supplier.entity';

export interface SupplierResponse {
  id: string;
  code: string;
  raisonSociale: string;
  contactNom: string | null;
  telephone: string | null;
  email: string | null;
  adresse: string | null;
  actif: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function toSupplierResponse(supplier: Supplier): SupplierResponse {
  return {
    id: supplier.id,
    code: supplier.code,
    raisonSociale: supplier.raisonSociale,
    contactNom: supplier.contactNom,
    telephone: supplier.telephone,
    email: supplier.email,
    adresse: supplier.adresse,
    actif: supplier.actif,
    createdAt: supplier.createdAt,
    updatedAt: supplier.updatedAt,
  };
}
