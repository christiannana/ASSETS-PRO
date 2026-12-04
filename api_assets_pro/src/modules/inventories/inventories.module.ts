import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { BarcodesModule } from '../barcodes/barcodes.module';
import { DocumentsModule } from '../documents/documents.module';
import { SettingsModule } from '../settings/settings.module';
import { Inventory } from './entities/inventory.entity';
import {
  AssetInventoriesController,
  InventoriesController,
} from './inventories.controller';
import { InventoriesService } from './inventories.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Inventory]),
    AuthModule,
    AuditModule,
    BarcodesModule,
    DocumentsModule,
    SettingsModule,
  ],
  controllers: [InventoriesController, AssetInventoriesController],
  providers: [InventoriesService],
  exports: [InventoriesService],
})
export class InventoriesModule {}
