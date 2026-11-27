import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { BarcodesModule } from '../barcodes/barcodes.module';
import { DocumentsModule } from '../documents/documents.module';
import { SettingsModule } from '../settings/settings.module';
import { AssetsController } from './assets.controller';
import { BarcodeBatchController } from './barcode-batch.controller';
import { AssetsService } from './assets.service';
import { AssetDocument } from './entities/asset-document.entity';
import { Asset } from './entities/asset.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Asset, AssetDocument]),
    AuthModule,
    SettingsModule,
    AuditModule,
    BarcodesModule,
    DocumentsModule,
  ],
  controllers: [AssetsController, BarcodeBatchController],
  providers: [AssetsService],
  exports: [AssetsService],
})
export class AssetsModule {}
