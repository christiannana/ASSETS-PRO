import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  StreamableFile,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  CurrentUser,
  RequirePermissions,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import {
  SiteScope,
  SiteScopeService,
} from '../auth/authorization/site-scope.service';
import { campaignVisibilitySql } from '../../common/campaigns/campaign-scope';
import { transferScopeSql } from '../../common/transfers/transfer-scope';
import { Document } from './entities/document.entity';
import { DocumentsService } from './documents.service';

@Controller('documents')
export class DocumentsController {
  constructor(
    private readonly documents: DocumentsService,
    private readonly dataSource: DataSource,
    private readonly scope: SiteScopeService,
  ) {}

  @Get(':id/download')
  @RequirePermissions('documents:read')
  async download(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<StreamableFile> {
    const document = await this.dataSource
      .getRepository(Document)
      .findOneBy({ id });
    if (!document) {
      throw new NotFoundException('Document introuvable.');
    }
    const scope = await this.scope.getScope(actor.userId);
    const params: unknown[] = [id];
    let siteFilter = '';
    if (!scope.tous) {
      params.push([...scope.siteIds]);
      siteFilter = `AND s.id = ANY($${params.length}::uuid[])`;
    }
    const [link] = await this.dataSource.query<{ id: string }[]>(
      `SELECT b.id
       FROM biens_documents bd
       INNER JOIN biens_immos b ON b.id = bd.bien_id AND b.deleted_at IS NULL
       INNER JOIN emplacements e ON e.id = b.emplacement_id
       INNER JOIN zones z ON z.id = e.zone_id
       INNER JOIN localisations l ON l.id = z.localisation_id
       INNER JOIN sites s ON s.id = l.site_id
       WHERE bd.document_id = $1 ${siteFilter}
       LIMIT 1`,
      params,
    );
    if (
      !link &&
      !(await this.visibleThroughTransfer(id, actor, scope)) &&
      !(await this.visibleThroughCampaign(id, actor, scope))
    ) {
      throw new NotFoundException('Document introuvable.');
    }
    return this.documents.open(document);
  }

  /**
   * A document attached to a campaign (attachment or scan photo) is downloadable by
   * whoever may read that campaign: `campagnes-inventaire:read` and the campaign
   * visible to them (perimeter site, assigned agent or creator).
   */
  private async visibleThroughCampaign(
    documentId: string,
    actor: AuthenticatedUser,
    scope: SiteScope,
  ): Promise<boolean> {
    if (!actor.permissions.has('campagnes-inventaire:read')) {
      return false;
    }
    const params: unknown[] = [documentId];
    const visibility = campaignVisibilitySql(scope, actor.userId, params);
    const [row] = await this.dataSource.query<{ id: string }[]>(
      `SELECT c.id
       FROM campagnes_documents cd
       INNER JOIN campagnes_inventaire c ON c.id = cd.campagne_id AND c.deleted_at IS NULL
       WHERE cd.document_id = $1 ${visibility}
       LIMIT 1`,
      params,
    );
    return Boolean(row);
  }

  /**
   * A document attached only to a transfer is downloadable by whoever may read
   * that transfer: `transferts:read` and the transfer inside their perimeter.
   */
  private async visibleThroughTransfer(
    documentId: string,
    actor: AuthenticatedUser,
    scope: SiteScope,
  ): Promise<boolean> {
    if (!actor.permissions.has('transferts:read')) {
      return false;
    }
    const params: unknown[] = [documentId];
    const scopeSql = transferScopeSql(scope, params);
    const [row] = await this.dataSource.query<{ id: string }[]>(
      `SELECT t.id
       FROM transferts_documents td
       INNER JOIN transferts_biens t ON t.id = td.transfert_id AND t.deleted_at IS NULL
       WHERE td.document_id = $1 ${scopeSql}
       LIMIT 1`,
      params,
    );
    return Boolean(row);
  }
}
