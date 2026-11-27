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
import { CreateSiteDto, SitesQueryDto, UpdateSiteDto } from './dto/site.dto';
import { SiteResponse, SiteTree } from './site.mapper';
import { SitesService } from './sites.service';

@Controller('sites')
export class SitesController {
  constructor(private readonly sites: SitesService) {}

  @Get()
  @RequirePermissions('sites:read')
  findAll(
    @Query() query: SitesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<Paginated<SiteResponse>> {
    return this.sites.findAll(query, actor);
  }

  @Get(':id/arborescence')
  @RequirePermissions('sites:read')
  tree(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SiteTree> {
    return this.sites.tree(id, actor);
  }

  @Get(':id')
  @RequirePermissions('sites:read')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SiteResponse> {
    return this.sites.findOne(id, actor);
  }

  @Post()
  @RequirePermissions('sites:create')
  create(
    @Body() dto: CreateSiteDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SiteResponse> {
    return this.sites.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions('sites:update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSiteDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SiteResponse> {
    return this.sites.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions('sites:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.sites.remove(id, actor);
  }

  @Post(':id/restore')
  @RequirePermissions('sites:restore')
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SiteResponse> {
    return this.sites.restore(id, actor);
  }
}
