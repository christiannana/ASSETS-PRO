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
import { CampaignGapsService } from './campaign-gaps.service';
import { CampaignScansService } from './campaign-scans.service';
import { CampaignsQueryService } from './campaigns-query.service';
import { CampaignsService } from './campaigns.service';
import {
  ApplyGapsDto,
  BatchScanDto,
  CampaignActionDto,
  CampaignsQueryDto,
  CancelCampaignDto,
  CloseCampaignDto,
  CreateCampaignDto,
  GapsQueryDto,
  LinesQueryDto,
  ReplaceAgentsDto,
  ReplaceScopesDto,
  ScanDto,
  UpdateCampaignDto,
  ValidateGapDto,
} from './dto/campaign.dto';

const UPLOAD_LIMIT = 100 * 1024 * 1024;

@Controller('campagnes-inventaire')
export class CampaignsController {
  constructor(
    private readonly campaigns: CampaignsService,
    private readonly reader: CampaignsQueryService,
    private readonly scans: CampaignScansService,
    private readonly gaps: CampaignGapsService,
  ) {}

  @Get()
  @RequirePermissions('campagnes-inventaire:read')
  findAll(
    @Query() query: CampaignsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reader.findAll(query, actor);
  }

  @Post()
  @RequirePermissions('campagnes-inventaire:create')
  create(
    @Body() dto: CreateCampaignDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaigns.create(dto, actor);
  }

  @Get(':id')
  @RequirePermissions('campagnes-inventaire:read')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reader.findOne(id, actor);
  }

  @Patch(':id')
  @RequirePermissions('campagnes-inventaire:update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCampaignDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaigns.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions('campagnes-inventaire:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaigns.remove(id, actor);
  }

  @Post(':id/restore')
  @RequirePermissions('campagnes-inventaire:restore')
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaigns.restore(id, actor);
  }

  @Put(':id/perimetres')
  @RequirePermissions('campagnes-inventaire:update')
  replaceScopes(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplaceScopesDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaigns.replaceScopes(id, dto, actor);
  }

  @Put(':id/agents')
  @RequirePermissions('campagnes-inventaire:update')
  replaceAgents(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplaceAgentsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaigns.replaceAgents(id, dto, actor);
  }

  @Post(':id/demarrer')
  @RequirePermissions('campagnes-inventaire:demarrer')
  start(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CampaignActionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaigns.start(id, dto, actor);
  }

  @Post(':id/cloturer')
  @RequirePermissions('campagnes-inventaire:cloturer')
  close(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseCampaignDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaigns.close(id, dto, actor);
  }

  @Post(':id/annuler')
  @RequirePermissions('campagnes-inventaire:update')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelCampaignDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaigns.cancel(id, dto, actor);
  }

  // ---------------------------------------------------------------- scans

  /** Multipart (field `photo`) or JSON: the body shape is the same either way. */
  @Post(':id/scans')
  @RequirePermissions('campagnes-inventaire:scanner')
  @UseInterceptors(
    FileInterceptor('photo', { limits: { fileSize: UPLOAD_LIMIT } }),
  )
  scan(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ScanDto,
    @UploadedFile() photo: { originalname: string; buffer: Buffer } | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.scans.scan(id, dto, photo, actor);
  }

  @Post(':id/scans/lot')
  @RequirePermissions('campagnes-inventaire:scanner')
  scanBatch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BatchScanDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.scans.batch(id, dto, actor);
  }

  // ---------------------------------------------------------------- lines

  @Get(':id/lignes')
  @RequirePermissions('campagnes-inventaire:read')
  lines(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: LinesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reader.lines(id, query, actor);
  }

  @Get(':id/avancement')
  @RequirePermissions('campagnes-inventaire:read')
  progress(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reader.progress(id, actor);
  }

  @Get(':id/ecarts')
  @RequirePermissions('campagnes-inventaire:read')
  gapList(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: GapsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reader.gaps(id, query, actor);
  }

  // `appliquer` is declared before `:ligneId/valider`: literal segments first.
  @Post(':id/ecarts/appliquer')
  @RequirePermissions('campagnes-inventaire:appliquer-ecarts')
  @HttpCode(HttpStatus.OK)
  applyGaps(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApplyGapsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.gaps.apply(id, dto, actor);
  }

  @Post(':id/ecarts/:ligneId/valider')
  @RequirePermissions('campagnes-inventaire:valider-ecarts')
  @HttpCode(HttpStatus.OK)
  validateGap(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('ligneId', ParseUUIDPipe) ligneId: string,
    @Body() dto: ValidateGapDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.gaps.validate(id, ligneId, dto, actor);
  }

  // ------------------------------------------------------------ documents

  @Get(':id/documents')
  @RequirePermissions('campagnes-inventaire:read', 'documents:read')
  documents(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reader.listDocuments(id, actor);
  }

  @Post(':id/documents')
  @RequirePermissions('campagnes-inventaire:read', 'documents:create')
  @UseInterceptors(
    FileInterceptor('fichier', { limits: { fileSize: UPLOAD_LIMIT } }),
  )
  upload(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: { originalname: string; buffer: Buffer } | undefined,
    @Body('typeDocument') typeDocument: DocumentType,
    @Body('description') description: string | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaigns.attachDocument(
      id,
      file,
      typeDocument,
      description ?? null,
      actor,
    );
  }

  @Delete(':id/documents/:documentId')
  @RequirePermissions('campagnes-inventaire:read', 'documents:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  detachDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaigns.detachDocument(id, documentId, actor);
  }
}
