import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AssetFamiliesController } from './asset-families.controller';
import { AssetFamiliesService } from './asset-families.service';
import { AssetFamily } from './entities/asset-family.entity';

@Module({
  imports: [TypeOrmModule.forFeature([AssetFamily])],
  controllers: [AssetFamiliesController],
  providers: [AssetFamiliesService],
  exports: [TypeOrmModule],
})
export class AssetFamiliesModule {}
