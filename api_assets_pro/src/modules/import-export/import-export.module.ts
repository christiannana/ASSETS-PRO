import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { InventoryCampaignsModule } from '../inventory-campaigns/inventory-campaigns.module';
import { SettingsModule } from '../settings/settings.module';
import { TransfersModule } from '../transfers/transfers.module';
import { CampaignReportController } from './campaign-report.controller';
import { ImportJob } from './entities/import-job.entity';
import { DepreciationExportService } from './export/amortissements-export.service';
import { BiensExportService } from './export/biens-export.service';
import { CampaignReportService } from './export/campaign-report.service';
import { TransfersExportService } from './export/transfers-export.service';
import { ImportExportController } from './import-export.controller';
import { BiensImportService } from './import/biens-import.service';
import { BiensTemplateService } from './import/biens-template.service';
import { ImportJobsService } from './import/import-jobs.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([ImportJob]),
    AuthModule,
    SettingsModule,
    AuditModule,
    TransfersModule,
    InventoryCampaignsModule,
  ],
  controllers: [ImportExportController, CampaignReportController],
  providers: [
    ImportJobsService,
    BiensTemplateService,
    BiensImportService,
    BiensExportService,
    DepreciationExportService,
    TransfersExportService,
    CampaignReportService,
  ],
  exports: [TypeOrmModule],
})
export class ImportExportModule {}
