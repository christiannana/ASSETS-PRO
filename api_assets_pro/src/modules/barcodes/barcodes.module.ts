import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { BarcodesController } from './barcodes.controller';
import { BarcodesService } from './barcodes.service';
import { Barcode } from './entities/barcode.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Barcode]), AuditModule, AuthModule],
  controllers: [BarcodesController],
  providers: [BarcodesService],
  exports: [BarcodesService],
})
export class BarcodesModule {}
