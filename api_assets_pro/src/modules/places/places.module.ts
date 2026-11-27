import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Place } from './entities/place.entity';
import { PlacesController } from './places.controller';
import { PlacesService } from './places.service';

@Module({
  imports: [TypeOrmModule.forFeature([Place]), AuthModule],
  controllers: [PlacesController],
  providers: [PlacesService],
  exports: [TypeOrmModule],
})
export class PlacesModule {}
