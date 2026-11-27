import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { BarcodesModule } from '../barcodes/barcodes.module';
import { DocumentsModule } from '../documents/documents.module';
import { SettingsModule } from '../settings/settings.module';
import { CampaignAccessService } from './campaign-access.service';
import { CampaignGapsService } from './campaign-gaps.service';
import { CampaignScansService } from './campaign-scans.service';
import { CampaignsController } from './campaigns.controller';
import { CampaignsQueryService } from './campaigns-query.service';
import { CampaignsService } from './campaigns.service';
import { CampaignAgent } from './entities/campaign-agent.entity';
import { CampaignDocument } from './entities/campaign-document.entity';
import { CampaignScope } from './entities/campaign-scope.entity';
import { InventoryCampaign } from './entities/inventory-campaign.entity';
import { InventoryLine } from './entities/inventory-line.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      InventoryCampaign,
      CampaignScope,
      CampaignAgent,
      InventoryLine,
      CampaignDocument,
    ]),
    AuthModule,
    SettingsModule,
    AuditModule,
    DocumentsModule,
    BarcodesModule,
  ],
  controllers: [CampaignsController],
  providers: [
    CampaignAccessService,
    CampaignsQueryService,
    CampaignsService,
    CampaignScansService,
    CampaignGapsService,
  ],
  exports: [TypeOrmModule, CampaignsQueryService],
})
export class InventoryCampaignsModule {}
