import {
  BadRequestException,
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
import { DocumentType } from '../documents/enums/document-type.enum';
import { AssetsService } from './assets.service';
import {
  AssetsQueryDto,
  CancelExitDto,
  CreateAssetDto,
  ExitAssetDto,
  HistoryQueryDto,
  IssueBarcodeDto,
  UpdateAssetDto,
} from './dto/asset.dto';

@Controller('biens')
export class AssetsController {
  constructor(private readonly assets: AssetsService) {}

  @Get('statistiques')
  @RequirePermissions('biens:read')
  statistics(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('siteId') siteId?: string,
    @Query('categorieId') categorieId?: string,
  ) {
    return this.assets.statistics(actor, siteId, categorieId);
  }

  @Get('scan/:valeurCodeBarre')
  @RequirePermissions('biens:read')
  async scan(
    @Param('valeurCodeBarre') valeur: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assets.scan(decodeURIComponent(valeur), actor);
  }

  @Get()
  @RequirePermissions('biens:read')
  findAll(
    @Query() query: AssetsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assets.findAll(query, actor);
  }

  @Post()
  @RequirePermissions('biens:create')
  @UseInterceptors(
    FileInterceptor('photo', { limits: { fileSize: 25 * 1024 * 1024 } }),
  )
  create(
    @Body() dto: CreateAssetDto,
    @UploadedFile() photo: { buffer: Buffer } | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assets.create(dto, actor, photo?.buffer);
  }

  @Get(':id/historique')
  @RequirePermissions('biens:read')
  history(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: HistoryQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assets.history(id, query, actor);
  }

  @Get(':id')
  @RequirePermissions('biens:read')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assets.findOne(id, actor);
  }

  @Patch(':id')
  @RequirePermissions('biens:update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAssetDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assets.update(id, dto, actor);
  }

  @Post(':id/photo')
  @RequirePermissions('biens:update')
  @UseInterceptors(
    FileInterceptor('photo', { limits: { fileSize: 25 * 1024 * 1024 } }),
  )
  replacePhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() photo: { buffer: Buffer } | undefined,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    if (!photo?.buffer?.length) {
      throw new BadRequestException('La photo est obligatoire.');
    }
    const host = request.get('host') ?? 'localhost';
    return this.assets.replacePhoto(
      id,
      photo.buffer,
      actor,
      `${request.protocol}://${host}`,
    );
  }

  @Get(':id/documents')
  @RequirePermissions('documents:read')
  documents(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assets.listDocuments(id, actor);
  }

  @Delete(':id/documents/:documentId')
  @RequirePermissions('documents:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  detachDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assets.detachDocument(id, documentId, actor);
  }

  @Post(':id/restore')
  @RequirePermissions('biens:restore')
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assets.restore(id, actor);
  }

  @Delete(':id')
  @RequirePermissions('biens:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assets.remove(id, actor);
  }

  @Post(':id/sortie')
  @RequirePermissions('biens:sortie')
  exit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExitAssetDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assets.exitAsset(id, dto, actor);
  }

  @Post(':id/annuler-sortie')
  @RequirePermissions('biens:annuler-sortie')
  cancelExit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelExitDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assets.cancelExit(id, dto.version, actor);
  }

  @Post(':id/code-barre')
  @RequirePermissions('codes-barres:create')
  issueBarcode(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: IssueBarcodeDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assets.issueBarcode(id, dto, actor);
  }

  @Post(':id/documents')
  @RequirePermissions('documents:create')
  @UseInterceptors(
    FileInterceptor('fichier', { limits: { fileSize: 100 * 1024 * 1024 } }),
  )
  upload(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: { originalname: string; buffer: Buffer } | undefined,
    @Body('typeDocument') typeDocument: DocumentType,
    @Body('description') description: string | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assets.attachDocument(
      id,
      file,
      typeDocument,
      description ?? null,
      actor,
    );
  }
}
