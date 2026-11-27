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
  CreatePlaceDto,
  PlacesQueryDto,
  UpdatePlaceDto,
} from './dto/place.dto';
import { PlaceResponse } from './place.mapper';
import { PlacesService } from './places.service';

@Controller('emplacements')
export class PlacesController {
  constructor(private readonly places: PlacesService) {}

  @Get()
  @RequirePermissions('emplacements:read')
  findAll(
    @Query() query: PlacesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<Paginated<PlaceResponse>> {
    return this.places.findAll(query, actor);
  }

  @Get(':id')
  @RequirePermissions('emplacements:read')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PlaceResponse> {
    return this.places.findOne(id, actor);
  }

  @Post()
  @RequirePermissions('emplacements:create')
  create(
    @Body() dto: CreatePlaceDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PlaceResponse> {
    return this.places.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions('emplacements:update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlaceDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PlaceResponse> {
    return this.places.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions('emplacements:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.places.remove(id, actor);
  }

  @Post(':id/restore')
  @RequirePermissions('emplacements:restore')
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PlaceResponse> {
    return this.places.restore(id, actor);
  }
}
