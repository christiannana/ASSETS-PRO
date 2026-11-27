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
import { AssetCategoryResponse } from './asset-category.mapper';
import { AssetCategoriesService } from './asset-categories.service';
import {
  AssetCategoriesQueryDto,
  CreateAssetCategoryDto,
  UpdateAssetCategoryDto,
} from './dto/asset-category.dto';

@Controller('categories-biens')
export class AssetCategoriesController {
  constructor(private readonly categories: AssetCategoriesService) {}

  @Get()
  @RequirePermissions('categories-biens:read')
  findAll(
    @Query() query: AssetCategoriesQueryDto,
  ): Promise<Paginated<AssetCategoryResponse>> {
    return this.categories.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('categories-biens:read')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AssetCategoryResponse> {
    return this.categories.findOne(id);
  }

  @Post()
  @RequirePermissions('categories-biens:create')
  create(
    @Body() dto: CreateAssetCategoryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AssetCategoryResponse> {
    return this.categories.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions('categories-biens:update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAssetCategoryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AssetCategoryResponse> {
    return this.categories.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions('categories-biens:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.categories.remove(id, actor);
  }

  @Post(':id/restore')
  @RequirePermissions('categories-biens:restore')
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AssetCategoryResponse> {
    return this.categories.restore(id, actor);
  }
}
