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
  Put,
  Query,
} from '@nestjs/common';
import { Paginated } from '../../common/pagination/pagination.util';
import {
  CurrentUser,
  RequirePermissions,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import {
  CreateRoleDto,
  ReplaceRolePermissionsDto,
  RolesQueryDto,
  UpdateRoleDto,
} from './dto/role.dto';
import { PermissionResponse, RoleResponse } from './role.mapper';
import { RolesService } from './roles.service';

@Controller('roles')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  @RequirePermissions('roles:read')
  findAll(@Query() query: RolesQueryDto): Promise<Paginated<RoleResponse>> {
    return this.roles.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('roles:read')
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<RoleResponse> {
    return this.roles.findOne(id);
  }

  @Post()
  @RequirePermissions('roles:create')
  create(
    @Body() dto: CreateRoleDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<RoleResponse> {
    return this.roles.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions('roles:update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<RoleResponse> {
    return this.roles.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions('roles:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.roles.remove(id, actor);
  }

  @Post(':id/restore')
  @RequirePermissions('roles:restore')
  @HttpCode(HttpStatus.OK)
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<RoleResponse> {
    return this.roles.restore(id, actor);
  }

  @Put(':id/permissions')
  @RequirePermissions('roles:update')
  replacePermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplaceRolePermissionsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<RoleResponse> {
    return this.roles.replacePermissions(id, dto, actor);
  }
}

@Controller('permissions')
export class PermissionsController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  @RequirePermissions('permissions:read')
  findAll(): Promise<PermissionResponse[]> {
    return this.roles.listPermissions();
  }
}
