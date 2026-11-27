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
  CreateLocationDto,
  LocationsQueryDto,
  UpdateLocationDto,
} from './dto/location.dto';
import { LocationResponse } from './location.mapper';
import { LocationsService } from './locations.service';

@Controller('localisations')
export class LocationsController {
  constructor(private readonly locations: LocationsService) {}

  @Get()
  @RequirePermissions('localisations:read')
  findAll(
    @Query() query: LocationsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<Paginated<LocationResponse>> {
    return this.locations.findAll(query, actor);
  }

  @Get(':id')
  @RequirePermissions('localisations:read')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<LocationResponse> {
    return this.locations.findOne(id, actor);
  }

  @Post()
  @RequirePermissions('localisations:create')
  create(
    @Body() dto: CreateLocationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<LocationResponse> {
    return this.locations.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions('localisations:update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLocationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<LocationResponse> {
    return this.locations.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions('localisations:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.locations.remove(id, actor);
  }

  @Post(':id/restore')
  @RequirePermissions('localisations:restore')
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<LocationResponse> {
    return this.locations.restore(id, actor);
  }
}
