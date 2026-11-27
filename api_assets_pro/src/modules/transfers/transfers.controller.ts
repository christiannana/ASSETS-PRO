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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  CurrentUser,
  RequirePermissions,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { DocumentType } from '../documents/enums/document-type.enum';
import {
  CancelTransferDto,
  CreateTransferDto,
  RejectTransferDto,
  TransferActionDto,
  TransfersQueryDto,
  UpdateTransferDto,
  ValidateTransferDto,
} from './dto/transfer.dto';
import { TransfersQueryService } from './transfers-query.service';
import { TransfersService } from './transfers.service';

@Controller('transferts')
export class TransfersController {
  constructor(
    private readonly transfers: TransfersService,
    private readonly reader: TransfersQueryService,
  ) {}

  @Get()
  @RequirePermissions('transferts:read')
  findAll(
    @Query() query: TransfersQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reader.findAll(query, actor);
  }

  @Post()
  @RequirePermissions('transferts:create')
  create(
    @Body() dto: CreateTransferDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.transfers.create(dto, actor);
  }

  @Get(':id')
  @RequirePermissions('transferts:read')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reader.findOne(id, actor);
  }

  @Patch(':id')
  @RequirePermissions('transferts:update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTransferDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.transfers.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions('transferts:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.transfers.remove(id, actor);
  }

  @Post(':id/restore')
  @RequirePermissions('transferts:restore')
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.transfers.restore(id, actor);
  }

  @Post(':id/soumettre')
  @RequirePermissions('transferts:soumettre')
  submit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransferActionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.transfers.submit(id, dto, actor);
  }

  @Post(':id/valider')
  @RequirePermissions('transferts:valider')
  validate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ValidateTransferDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.transfers.validate(id, dto, actor);
  }

  @Post(':id/rejeter')
  @RequirePermissions('transferts:rejeter')
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectTransferDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.transfers.reject(id, dto, actor);
  }

  @Post(':id/annuler')
  @RequirePermissions('transferts:annuler')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelTransferDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.transfers.cancel(id, dto, actor);
  }

  @Post(':id/executer')
  @RequirePermissions('transferts:executer')
  execute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransferActionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.transfers.execute(id, dto, actor);
  }

  @Get(':id/documents')
  @RequirePermissions('transferts:read', 'documents:read')
  documents(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.transfers.listDocuments(id, actor);
  }

  @Post(':id/documents')
  @RequirePermissions('transferts:read', 'documents:create')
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
    return this.transfers.attachDocument(
      id,
      file,
      typeDocument,
      description ?? null,
      actor,
    );
  }

  @Delete(':id/documents/:documentId')
  @RequirePermissions('transferts:read', 'documents:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  detachDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.transfers.detachDocument(id, documentId, actor);
  }
}
