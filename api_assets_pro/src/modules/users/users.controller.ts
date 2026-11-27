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
  CreateUserDto,
  ReplaceUserRolesDto,
  ReplaceUserSitesDto,
  UpdateUserDto,
  UsersQueryDto,
} from './dto/user.dto';
import { UserResponse } from './user.mapper';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermissions('users:read')
  findAll(@Query() query: UsersQueryDto): Promise<Paginated<UserResponse>> {
    return this.users.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('users:read')
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<UserResponse> {
    return this.users.findOne(id);
  }

  @Post()
  @RequirePermissions('users:create')
  create(
    @Body() dto: CreateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    return this.users.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions('users:update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    return this.users.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions('users:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.users.remove(id, actor);
  }

  @Post(':id/restore')
  @RequirePermissions('users:restore')
  @HttpCode(HttpStatus.OK)
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    return this.users.restore(id, actor);
  }

  @Post(':id/activer')
  @RequirePermissions('users:update')
  @HttpCode(HttpStatus.OK)
  activate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    return this.users.activate(id, actor);
  }

  @Post(':id/desactiver')
  @RequirePermissions('users:update')
  @HttpCode(HttpStatus.OK)
  deactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    return this.users.deactivate(id, actor);
  }

  @Post(':id/deverrouiller')
  @RequirePermissions('users:update')
  @HttpCode(HttpStatus.OK)
  unlock(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    return this.users.unlock(id, actor);
  }

  @Put(':id/roles')
  @RequirePermissions('users:update')
  replaceRoles(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplaceUserRolesDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    return this.users.replaceRoles(id, dto, actor);
  }

  @Put(':id/sites')
  @RequirePermissions('users:update')
  replaceSites(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplaceUserSitesDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    return this.users.replaceSites(id, dto, actor);
  }
}
