import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import {
  CurrentUser,
  RequirePermissions,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import {
  CreateInventoryDto,
  InventoriesQueryDto,
  InventoryBatchDto,
  UpdateInventoryDto,
} from './dto/inventory.dto';
import { InventoriesService } from './inventories.service';

const UPLOAD_LIMIT = 25 * 1024 * 1024;

@Controller('inventaires')
export class InventoriesController {
  constructor(private readonly inventories: InventoriesService) {}

  @Get()
  @RequirePermissions('inventaires:read')
  findAll(
    @Query() query: InventoriesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.inventories.findAll(query, actor);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions('inventaires:create')
  @UseInterceptors(
    FileInterceptor('photo', { limits: { fileSize: UPLOAD_LIMIT } }),
  )
  create(
    @Body() dto: CreateInventoryDto,
    @UploadedFile() photo: { originalname: string; buffer: Buffer } | undefined,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    const host = request.get('host') ?? 'localhost';
    return this.inventories.create(
      dto,
      photo,
      actor,
      `${request.protocol}://${host}`,
    );
  }

  @Post('lot')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions('inventaires:create')
  createBatch(
    @Body() dto: InventoryBatchDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.inventories.createBatch(dto.scans, actor);
  }

  @Patch(':id')
  @RequirePermissions('inventaires:create')
  @UseInterceptors(
    FileInterceptor('photo', { limits: { fileSize: UPLOAD_LIMIT } }),
  )
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInventoryDto,
    @UploadedFile() photo: { originalname: string; buffer: Buffer } | undefined,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    const host = request.get('host') ?? 'localhost';
    return this.inventories.update(
      id,
      dto,
      photo,
      actor,
      `${request.protocol}://${host}`,
    );
  }
}

@Controller('biens/:bienId/inventaires')
export class AssetInventoriesController {
  constructor(private readonly inventories: InventoriesService) {}

  @Get()
  @RequirePermissions('inventaires:read')
  findByAsset(
    @Param('bienId', ParseUUIDPipe) bienId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.inventories.findByAsset(bienId, actor);
  }
}
