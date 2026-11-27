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
import { AssetFamilyResponse } from './asset-family.mapper';
import { AssetFamiliesService } from './asset-families.service';
import {
  AssetFamiliesQueryDto,
  CreateAssetFamilyDto,
  UpdateAssetFamilyDto,
} from './dto/asset-family.dto';

@Controller('familles-biens')
export class AssetFamiliesController {
  constructor(private readonly families: AssetFamiliesService) {}

  @Get()
  @RequirePermissions('familles-biens:read')
  findAll(
    @Query() query: AssetFamiliesQueryDto,
  ): Promise<Paginated<AssetFamilyResponse>> {
    return this.families.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('familles-biens:read')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AssetFamilyResponse> {
    return this.families.findOne(id);
  }

  @Post()
  @RequirePermissions('familles-biens:create')
  create(
    @Body() dto: CreateAssetFamilyDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AssetFamilyResponse> {
    return this.families.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions('familles-biens:update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAssetFamilyDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AssetFamilyResponse> {
    return this.families.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions('familles-biens:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.families.remove(id, actor);
  }

  @Post(':id/restore')
  @RequirePermissions('familles-biens:restore')
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AssetFamilyResponse> {
    return this.families.restore(id, actor);
  }
}
