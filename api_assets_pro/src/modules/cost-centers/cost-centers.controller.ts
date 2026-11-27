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
import { CostCenterResponse } from './cost-center.mapper';
import { CostCentersService } from './cost-centers.service';
import {
  CostCentersQueryDto,
  CreateCostCenterDto,
  UpdateCostCenterDto,
} from './dto/cost-center.dto';

@Controller('centres-couts')
export class CostCentersController {
  constructor(private readonly centers: CostCentersService) {}

  @Get()
  @RequirePermissions('centres-couts:read')
  findAll(
    @Query() query: CostCentersQueryDto,
  ): Promise<Paginated<CostCenterResponse>> {
    return this.centers.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('centres-couts:read')
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<CostCenterResponse> {
    return this.centers.findOne(id);
  }

  @Post()
  @RequirePermissions('centres-couts:create')
  create(
    @Body() dto: CreateCostCenterDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<CostCenterResponse> {
    return this.centers.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions('centres-couts:update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCostCenterDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<CostCenterResponse> {
    return this.centers.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions('centres-couts:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.centers.remove(id, actor);
  }

  @Post(':id/restore')
  @RequirePermissions('centres-couts:restore')
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<CostCenterResponse> {
    return this.centers.restore(id, actor);
  }
}
