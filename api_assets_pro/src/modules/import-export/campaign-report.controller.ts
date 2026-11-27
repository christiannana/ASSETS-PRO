import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  StreamableFile,
} from '@nestjs/common';
import {
  CurrentUser,
  RequirePermissions,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { CampaignReportService } from './export/campaign-report.service';

/**
 * `GET /campagnes-inventaire/:id/rapport` lives here, not in the campaigns module, so that the
 * Excel code stays in one module and the campaigns module does not depend on it.
 */
@Controller('campagnes-inventaire')
export class CampaignReportController {
  constructor(private readonly report: CampaignReportService) {}

  @Get(':id/rapport')
  @RequirePermissions('import-export:exporter', 'campagnes-inventaire:read')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  export(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<StreamableFile> {
    return this.report.export(id, actor);
  }
}
