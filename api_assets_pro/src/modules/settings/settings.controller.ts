import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { Paginated } from '../../common/pagination/pagination.util';
import {
  CurrentUser,
  RequirePermissions,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { SettingsQueryDto, UpdateSettingDto } from './dto/setting.dto';
import { SettingResponse } from './setting.mapper';
import { SettingsWriteService } from './settings-write.service';

@Controller('parametres')
export class SettingsController {
  constructor(private readonly settings: SettingsWriteService) {}

  @Get()
  @RequirePermissions('parametres:read')
  findAll(
    @Query() query: SettingsQueryDto,
  ): Promise<Paginated<SettingResponse>> {
    return this.settings.findAll(query);
  }

  @Get(':cle')
  @RequirePermissions('parametres:read')
  findOne(@Param('cle') cle: string): Promise<SettingResponse> {
    return this.settings.findOne(cle);
  }

  @Put(':cle')
  @RequirePermissions('parametres:update')
  update(
    @Param('cle') cle: string,
    @Body() dto: UpdateSettingDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SettingResponse> {
    return this.settings.update(cle, dto.valeur, actor);
  }
}
