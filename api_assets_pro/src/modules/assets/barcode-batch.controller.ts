import { Body, Controller, Post } from '@nestjs/common';
import {
  CurrentUser,
  RequirePermissions,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { AssetsService } from './assets.service';
import { GenerateBarcodeBatchDto } from './dto/asset.dto';

@Controller('codes-barres')
export class BarcodeBatchController {
  constructor(private readonly assets: AssetsService) {}

  @Post('generer-lot')
  @RequirePermissions('codes-barres:create')
  generate(
    @Body() dto: GenerateBarcodeBatchDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assets.generateBatch(dto, actor);
  }
}
