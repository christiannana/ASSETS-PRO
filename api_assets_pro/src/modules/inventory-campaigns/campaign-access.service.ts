import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { campaignVisibilitySql } from '../../common/campaigns/campaign-scope';
import { notFound } from '../../common/referentials/http';
import {
  SiteScope,
  SiteScopeService,
} from '../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { InventoryCampaign } from './entities/inventory-campaign.entity';

export type LockMode = 'update' | 'share';

/**
 * Who may see a campaign, and the row lock taken before changing it. `update` blocks
 * every other writer (start, close, edit); `share` lets scans and gap treatment run
 * side by side while still waiting for a closing in progress.
 */
@Injectable()
export class CampaignAccessService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly scope: SiteScopeService,
  ) {}

  /** Visible campaign, row-locked for the rest of the transaction; 404 otherwise. */
  async lock(
    manager: EntityManager,
    id: string,
    actor: AuthenticatedUser,
    mode: LockMode,
    options: { withDeleted?: boolean } = {},
  ): Promise<InventoryCampaign> {
    const scope = await this.scope.getScope(actor.userId);
    const params: unknown[] = [id];
    const deleted = options.withDeleted ? '' : 'AND c.deleted_at IS NULL';
    const [row] = await manager.query<{ id: string }[]>(
      `SELECT c.id FROM campagnes_inventaire c
       WHERE c.id = $1 ${deleted} ${campaignVisibilitySql(scope, actor.userId, params)}
       FOR ${mode === 'update' ? 'UPDATE' : 'SHARE'} OF c`,
      params,
    );
    if (!row) {
      throw notFound('Campagne introuvable.');
    }
    return manager.findOneOrFail(InventoryCampaign, {
      where: { id },
      withDeleted: options.withDeleted === true,
    });
  }

  /** Visibility check without a lock (reads only). */
  async requireVisible(
    id: string,
    actor: AuthenticatedUser,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<void> {
    const scope = await this.scope.getScope(actor.userId);
    const params: unknown[] = [id];
    const [row] = await manager.query<{ id: string }[]>(
      `SELECT c.id FROM campagnes_inventaire c
       WHERE c.id = $1 AND c.deleted_at IS NULL
         ${campaignVisibilitySql(scope, actor.userId, params)}`,
      params,
    );
    if (!row) {
      throw notFound('Campagne introuvable.');
    }
  }

  /**
   * A non-administrator may only change a campaign whose every perimeter site is
   * theirs; otherwise it answers 404 as if the campaign did not exist.
   */
  async assertAllSitesInScope(
    manager: EntityManager,
    campaignId: string,
    scope: SiteScope,
  ): Promise<void> {
    if (scope.tous) {
      return;
    }
    const [outside] = await manager.query<{ id: string }[]>(
      `SELECT p.id FROM campagnes_perimetres p
       WHERE p.campagne_id = $1 AND NOT (p.site_id = ANY($2::uuid[]))
       LIMIT 1`,
      [campaignId, [...scope.siteIds]],
    );
    if (outside) {
      throw notFound('Campagne introuvable.');
    }
  }
}
