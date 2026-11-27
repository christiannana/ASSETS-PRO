import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Paginated,
  paginateQuery,
} from '../../common/pagination/pagination.util';
import { assertUnused, insertId } from '../../common/referentials/guards';
import { conflict, notFound } from '../../common/referentials/http';
import { applyActif, applySearch } from '../../common/referentials/query';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import {
  CreateSupplierDto,
  SuppliersQueryDto,
  UpdateSupplierDto,
} from './dto/supplier.dto';
import { Supplier } from './entities/supplier.entity';
import { SupplierResponse, toSupplierResponse } from './supplier.mapper';

@Injectable()
export class SuppliersService {
  constructor(
    @InjectRepository(Supplier)
    private readonly suppliers: Repository<Supplier>,
  ) {}

  findAll(query: SuppliersQueryDto): Promise<Paginated<SupplierResponse>> {
    const qb = this.suppliers.createQueryBuilder('fournisseur');
    applySearch(
      qb,
      'fournisseur',
      ['code', 'raisonSociale', 'contactNom'],
      query.search,
    );
    applyActif(qb, 'fournisseur', query.actif);
    return paginateQuery(
      qb,
      query,
      {
        sortableFields: {
          code: 'fournisseur.code',
          raisonSociale: 'fournisseur.raisonSociale',
          actif: 'fournisseur.actif',
          createdAt: 'fournisseur.createdAt',
        },
        defaultSort: [{ column: 'fournisseur.code', direction: 'ASC' }],
      },
      toSupplierResponse,
    );
  }

  async findOne(id: string): Promise<SupplierResponse> {
    return toSupplierResponse(await this.getOrFail(id));
  }

  async create(
    dto: CreateSupplierDto,
    actor: AuthenticatedUser,
  ): Promise<SupplierResponse> {
    const id = await insertId(this.suppliers, {
      code: dto.code,
      raisonSociale: dto.raisonSociale,
      contactNom: dto.contactNom ?? null,
      telephone: dto.telephone ?? null,
      email: dto.email ?? null,
      adresse: dto.adresse ?? null,
      actif: dto.actif ?? true,
      createdBy: actor.userId,
      updatedBy: actor.userId,
    });
    return toSupplierResponse(await this.suppliers.findOneByOrFail({ id }));
  }

  async update(
    id: string,
    dto: UpdateSupplierDto,
    actor: AuthenticatedUser,
  ): Promise<SupplierResponse> {
    await this.getOrFail(id);
    await this.suppliers.update(
      { id },
      {
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(dto.raisonSociale !== undefined
          ? { raisonSociale: dto.raisonSociale }
          : {}),
        ...(dto.contactNom !== undefined ? { contactNom: dto.contactNom } : {}),
        ...(dto.telephone !== undefined ? { telephone: dto.telephone } : {}),
        ...(dto.email !== undefined ? { email: dto.email } : {}),
        ...(dto.adresse !== undefined ? { adresse: dto.adresse } : {}),
        ...(dto.actif !== undefined ? { actif: dto.actif } : {}),
        updatedBy: actor.userId,
      },
    );
    return toSupplierResponse(await this.suppliers.findOneByOrFail({ id }));
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    await this.getOrFail(id);
    await assertUnused(this.suppliers.manager, 'fournisseur', id);
    await this.suppliers.update(
      { id },
      { deletedAt: new Date(), updatedBy: actor.userId },
    );
  }

  async restore(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<SupplierResponse> {
    const supplier = await this.suppliers.findOne({
      where: { id },
      withDeleted: true,
    });
    if (!supplier) {
      throw notFound('Fournisseur introuvable.');
    }
    if (supplier.deletedAt === null) {
      throw conflict('DEJA_ACTIF', "Cette ressource n'est pas supprimée.");
    }
    supplier.deletedAt = null;
    supplier.updatedBy = actor.userId;
    await this.suppliers.save(supplier);
    return toSupplierResponse(supplier);
  }

  private async getOrFail(id: string): Promise<Supplier> {
    const supplier = await this.suppliers.findOneBy({ id });
    if (!supplier) {
      throw notFound('Fournisseur introuvable.');
    }
    return supplier;
  }
}
