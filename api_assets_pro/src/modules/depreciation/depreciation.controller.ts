import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  CurrentUser,
  RequirePermissions,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { DepreciationCalculationService } from './depreciation-calculation.service';
import { DepreciationLockService } from './depreciation-lock.service';
import { DepreciationQueryService } from './depreciation-query.service';
import {
  CalculateDepreciationDto,
  DepreciationsQueryDto,
} from './dto/depreciation.dto';

@Controller('amortissements')
export class DepreciationController {
  constructor(
    private readonly calculation: DepreciationCalculationService,
    private readonly locking: DepreciationLockService,
    private readonly reader: DepreciationQueryService,
  ) {}

  @Get()
  @RequirePermissions('amortissements:read')
  findAll(
    @Query() query: DepreciationsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reader.findAll(query, actor);
  }

  /** The permission is required even for a simulation: it exposes the same figures. */
  @Post('calculer')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('amortissements:calculer')
  calculate(
    @Body() dto: CalculateDepreciationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.calculation.calculate(dto, actor);
  }

  @Post('exercices/:exercice/verrouiller')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('amortissements:verrouiller')
  lock(
    @Param('exercice', ParseIntPipe) exercice: number,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.locking.lock(exercice, actor);
  }
}

/** Plan of one asset, next to the asset routes. Needs both `amortissements:read` and `biens:read`. */
@Controller('biens')
export class AssetDepreciationPlanController {
  constructor(private readonly reader: DepreciationQueryService) {}

  @Get(':id/plan-amortissement')
  @RequirePermissions('amortissements:read', 'biens:read')
  plan(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reader.plan(id, actor);
  }
}
