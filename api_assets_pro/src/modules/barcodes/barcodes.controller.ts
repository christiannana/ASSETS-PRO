import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { DataSource } from 'typeorm';
import {
  CurrentUser,
  RequirePermissions,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { SiteScopeService } from '../auth/authorization/site-scope.service';
import { BarcodesService } from './barcodes.service';
import { BarcodeLabelsDto } from './dto/barcode-labels.dto';
import { BarcodesQueryDto } from './dto/barcodes-query.dto';

@Controller('codes-barres')
export class BarcodesController {
  constructor(
    private readonly barcodes: BarcodesService,
    private readonly dataSource: DataSource,
    private readonly scope: SiteScopeService,
  ) {}

  @Get()
  @RequirePermissions('codes-barres:read')
  async findAll(
    @Query() query: BarcodesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const scope = await this.scope.getScope(actor.userId);
    return this.barcodes.findAll(this.dataSource.manager, query, scope);
  }

  @Post('etiquettes')
  @RequirePermissions('codes-barres:read')
  async labels(
    @Body() dto: BarcodeLabelsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Res() response: Response,
  ): Promise<void> {
    const scope = await this.scope.getScope(actor.userId);
    const pdf = await this.barcodes.labels(this.dataSource.manager, dto.ids, scope);
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader('Content-Disposition', 'attachment; filename="etiquettes-codes-barres.pdf"');
    response.send(pdf);
  }

  @Get(':id/image')
  @RequirePermissions('codes-barres:read')
  async image(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('format') format: 'png' | 'svg' = 'png',
    @CurrentUser() actor: AuthenticatedUser,
    @Res() response: Response,
  ): Promise<void> {
    const scope = await this.scope.getScope(actor.userId);
    const image = await this.barcodes.render(
      this.dataSource.manager,
      id,
      format === 'svg' ? 'svg' : 'png',
      scope,
    );
    response.setHeader('Content-Type', image.type);
    response.setHeader('Cache-Control', 'private, max-age=86400');
    response.send(image.body);
  }
}
