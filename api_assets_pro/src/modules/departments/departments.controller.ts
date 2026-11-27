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
import { DepartmentResponse } from './department.mapper';
import { DepartmentsService } from './departments.service';
import {
  CreateDepartmentDto,
  DepartmentsQueryDto,
  ReplaceDepartmentCostCentersDto,
  UpdateDepartmentDto,
} from './dto/department.dto';

@Controller('services')
export class DepartmentsController {
  constructor(private readonly departments: DepartmentsService) {}

  @Get()
  @RequirePermissions('services:read')
  findAll(
    @Query() query: DepartmentsQueryDto,
  ): Promise<Paginated<DepartmentResponse>> {
    return this.departments.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('services:read')
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<DepartmentResponse> {
    return this.departments.findOne(id);
  }

  @Post()
  @RequirePermissions('services:create')
  create(
    @Body() dto: CreateDepartmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DepartmentResponse> {
    return this.departments.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions('services:update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDepartmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DepartmentResponse> {
    return this.departments.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions('services:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.departments.remove(id, actor);
  }

  @Post(':id/restore')
  @RequirePermissions('services:restore')
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DepartmentResponse> {
    return this.departments.restore(id, actor);
  }

  @Put(':id/centres-couts')
  @RequirePermissions('services:update')
  replaceCostCenters(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplaceDepartmentCostCentersDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DepartmentResponse> {
    return this.departments.replaceCostCenters(id, dto, actor);
  }
}
