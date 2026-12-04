import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  CurrentUser,
  RequirePermissions,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { AssetsQueryDto } from '../assets/dto/asset.dto';
import { DepreciationExportQueryDto } from './dto/export-query.dto';
import { DepreciationExportService } from './export/amortissements-export.service';
import { BiensExportService } from './export/biens-export.service';
import { TransfersExportService } from './export/transfers-export.service';
import { MAX_IMPORT_BYTES } from './import/biens-columns';
import { BiensImportService } from './import/biens-import.service';
import { BiensTemplateService } from './import/biens-template.service';
import { ImportJobsService } from './import/import-jobs.service';
import { attachment, exportFileName, XLSX_MIME } from './xlsx/xlsx-stream';

/** Files hold business data: never cached, never sniffed. */
const NO_STORE = 'no-store';

@Controller('import-export')
export class ImportExportController {
  constructor(
    private readonly template: BiensTemplateService,
    private readonly importer: BiensImportService,
    private readonly jobs: ImportJobsService,
    private readonly biensExport: BiensExportService,
    private readonly depreciationExport: DepreciationExportService,
    private readonly transfersExport: TransfersExportService,
  ) {}

  @Get('biens/modele')
  @RequirePermissions('import-export:importer')
  @Header('Cache-Control', NO_STORE)
  @Header('X-Content-Type-Options', 'nosniff')
  async downloadTemplate(
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.template.build(actor), {
      type: XLSX_MIME,
      disposition: attachment(exportFileName('modele-import-biens')),
    });
  }

  @Post('biens/importer')
  @RequirePermissions('import-export:importer')
  @UseInterceptors(
    FileInterceptor('fichier', { limits: { fileSize: MAX_IMPORT_BYTES } }),
  )
  importAssets(
    @UploadedFile() file: { originalname: string; buffer: Buffer } | undefined,
    @Body('mode') mode: string | undefined,
    @Body('partiel') partiel: string | undefined,
    @Body('genererCodesBarres') genererCodesBarres: string | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.importer.import(
      file,
      { mode, partiel, genererCodesBarres },
      actor,
    );
  }

  @Get('jobs/:id')
  @RequirePermissions('import-export:importer')
  job(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.jobs.findOne(id, actor);
  }

  @Get('biens/exporter')
  @RequirePermissions('import-export:exporter', 'biens:read')
  @Header('Cache-Control', NO_STORE)
  @Header('X-Content-Type-Options', 'nosniff')
  exportAssets(
    @Query() query: AssetsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<StreamableFile> {
    return this.biensExport.export(query, actor);
  }

  @Get('amortissements/exporter')
  @RequirePermissions('import-export:exporter', 'amortissements:read')
  @Header('Cache-Control', NO_STORE)
  @Header('X-Content-Type-Options', 'nosniff')
  exportDepreciations(
    @Query() query: DepreciationExportQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<StreamableFile> {
    return this.depreciationExport.export(query, actor);
  }

  @Get('transferts/:id/exporter')
  @RequirePermissions('import-export:exporter', 'transferts:read')
  @Header('Cache-Control', NO_STORE)
  @Header('X-Content-Type-Options', 'nosniff')
  exportTransfer(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<StreamableFile> {
    return this.transfersExport.export(id, actor);
  }
}
