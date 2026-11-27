import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Zone } from './entities/zone.entity';
import { ZonesController } from './zones.controller';
import { ZonesService } from './zones.service';

@Module({
  imports: [TypeOrmModule.forFeature([Zone]), AuthModule],
  controllers: [ZonesController],
  providers: [ZonesService],
  exports: [TypeOrmModule],
})
export class ZonesModule {}
