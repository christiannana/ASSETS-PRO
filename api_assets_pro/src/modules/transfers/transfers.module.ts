import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { DocumentsModule } from '../documents/documents.module';
import { SettingsModule } from '../settings/settings.module';
import { TransferDocument } from './entities/transfer-document.entity';
import { TransferLine } from './entities/transfer-line.entity';
import { Transfer } from './entities/transfer.entity';
import { TransfersController } from './transfers.controller';
import { TransfersQueryService } from './transfers-query.service';
import { TransfersService } from './transfers.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Transfer, TransferLine, TransferDocument]),
    AuthModule,
    SettingsModule,
    AuditModule,
    DocumentsModule,
  ],
  controllers: [TransfersController],
  providers: [TransfersService, TransfersQueryService],
  exports: [TypeOrmModule, TransfersQueryService],
})
export class TransfersModule {}
