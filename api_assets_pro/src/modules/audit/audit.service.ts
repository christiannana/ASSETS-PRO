import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { auditDiff } from '../../common/assets/audit-diff';
import { currentRequestActor } from '../../common/context/request-actor';
import { AssetAuditLog } from './entities/asset-audit-log.entity';
import { AuditAction } from './enums/audit-action.enum';

export interface AuditWrite {
  bienId: string;
  action: AuditAction;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  referenceExterne?: string | null;
}

@Injectable()
export class AuditService {
  async record(manager: EntityManager, input: AuditWrite): Promise<void> {
    const diff = auditDiff(input.before, input.after);
    let action = input.action;
    if (
      action === AuditAction.MODIFICATION &&
      diff.champs.length === 1 &&
      diff.champs[0] === 'statut'
    ) {
      action = AuditAction.CHANGEMENT_STATUT;
    }
    const actor = currentRequestActor();
    await manager.insert(AssetAuditLog, {
      bienId: input.bienId,
      userId: actor.userId,
      action,
      anciennesValeurs: diff.anciennes as never,
      nouvellesValeurs: diff.nouvelles as never,
      champsModifies: diff.champs,
      referenceExterne: input.referenceExterne ?? null,
      ip: actor.ip,
      userAgent: actor.userAgent,
    });
  }

  /**
   * Same as `record` for many entries, in a single INSERT (bulk operations such
   * as the depreciation calculation). No status shortcut: entries are written as given.
   */
  async recordMany(
    manager: EntityManager,
    inputs: readonly AuditWrite[],
  ): Promise<void> {
    if (inputs.length === 0) {
      return;
    }
    const actor = currentRequestActor();
    await manager.insert(
      AssetAuditLog,
      inputs.map((input) => {
        const diff = auditDiff(input.before, input.after);
        return {
          bienId: input.bienId,
          userId: actor.userId,
          action: input.action,
          anciennesValeurs: diff.anciennes as never,
          nouvellesValeurs: diff.nouvelles as never,
          champsModifies: diff.champs,
          referenceExterne: input.referenceExterne ?? null,
          ip: actor.ip,
          userAgent: actor.userAgent,
        };
      }),
    );
  }
}
