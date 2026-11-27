import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Paginated } from '../../common/pagination/pagination.util';
import {
  CurrentUser,
  RequirePermissions,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import {
  CreateSupplierDto,
  SuppliersQueryDto,
  UpdateSupplierDto,
} from './dto/supplier.dto';
import { SupplierResponse } from './supplier.mapper';
import { SuppliersService } from './suppliers.service';

@Controller('fournisseurs')
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get()
  @RequirePermissions('fournisseurs:read')
  findAll(
    @Query() query: SuppliersQueryDto,
  ): Promise<Paginated<SupplierResponse>> {
    return this.suppliers.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('fournisseurs:read')
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<SupplierResponse> {
    return this.suppliers.findOne(id);
  }

  @Post()
  @RequirePermissions('fournisseurs:create')
  create(
    @Body() dto: CreateSupplierDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SupplierResponse> {
    return this.suppliers.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions('fournisseurs:update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSupplierDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SupplierResponse> {
    return this.suppliers.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions('fournisseurs:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.suppliers.remove(id, actor);
  }

  @Post(':id/restore')
  @RequirePermissions('fournisseurs:restore')
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SupplierResponse> {
    return this.suppliers.restore(id, actor);
  }
}
