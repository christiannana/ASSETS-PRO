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
import { CreateZoneDto, UpdateZoneDto, ZonesQueryDto } from './dto/zone.dto';
import { ZoneResponse } from './zone.mapper';
import { ZonesService } from './zones.service';

@Controller('zones')
export class ZonesController {
  constructor(private readonly zones: ZonesService) {}

  @Get()
  @RequirePermissions('zones:read')
  findAll(
    @Query() query: ZonesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<Paginated<ZoneResponse>> {
    return this.zones.findAll(query, actor);
  }

  @Get(':id')
  @RequirePermissions('zones:read')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ZoneResponse> {
    return this.zones.findOne(id, actor);
  }

  @Post()
  @RequirePermissions('zones:create')
  create(
    @Body() dto: CreateZoneDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ZoneResponse> {
    return this.zones.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions('zones:update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateZoneDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ZoneResponse> {
    return this.zones.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions('zones:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.zones.remove(id, actor);
  }

  @Post(':id/restore')
  @RequirePermissions('zones:restore')
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ZoneResponse> {
    return this.zones.restore(id, actor);
  }
}
