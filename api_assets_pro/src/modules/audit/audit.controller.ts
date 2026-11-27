import { Controller, Get, Query } from '@nestjs/common';
import {
  CurrentUser,
  RequirePermissions,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { AuditQueryService } from './audit-query.service';
import { AuditQueryDto } from './dto/audit-query.dto';

@Controller('audit')
export class AuditController {
  constructor(private readonly audit: AuditQueryService) {}

  @Get('biens')
  @RequirePermissions('audit:read')
  findAll(
    @Query() query: AuditQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.audit.findAll(query, actor);
  }
}
