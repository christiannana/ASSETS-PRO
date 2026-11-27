import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { SettingsModule } from '../settings/settings.module';
import { DepreciationCalculationService } from './depreciation-calculation.service';
import { DepreciationLockService } from './depreciation-lock.service';
import { DepreciationParametersService } from './depreciation-parameters.service';
import { DepreciationQueryService } from './depreciation-query.service';
import {
  AssetDepreciationPlanController,
  DepreciationController,
} from './depreciation.controller';

@Module({
  imports: [AuthModule, SettingsModule, AuditModule],
  controllers: [DepreciationController, AssetDepreciationPlanController],
  providers: [
    DepreciationParametersService,
    DepreciationCalculationService,
    DepreciationLockService,
    DepreciationQueryService,
  ],
})
export class DepreciationModule {}
