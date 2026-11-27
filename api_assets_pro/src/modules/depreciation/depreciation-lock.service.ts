import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { guardViolationToException } from '../../common/errors/guard-violation';
import { unprocessable } from '../../common/referentials/http';
import { SiteScopeService } from '../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { exerciceLockSql } from './depreciation-sql';
import { MAX_EXERCICE, MIN_EXERCICE } from './dto/depreciation.dto';

export interface LockResult {
  exercice: number;
  /** Lines locked by this call. */
  verrouilles: number;
  /** Lines that were already locked. */
  dejaVerrouilles: number;
  total: number;
}

@Injectable()
export class DepreciationLockService {
  private readonly logger = new Logger(DepreciationLockService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly scope: SiteScopeService,
  ) {}

  /**
   * Locks every line of the exercice with a single UPDATE, under the lock shared
   * with the calculation. There is no unlock through the API (H7-14).
   */
  async lock(exercice: number, actor: AuthenticatedUser): Promise<LockResult> {
    if (
      !Number.isInteger(exercice) ||
      exercice < MIN_EXERCICE ||
      exercice > MAX_EXERCICE
    ) {
      throw unprocessable(
        `L’exercice doit être compris entre ${MIN_EXERCICE} et ${MAX_EXERCICE}.`,
        { code: 'PARAMETRE_INVALIDE' },
      );
    }
    const scope = await this.scope.getScope(actor.userId);
    const result = await this.dataSource.transaction(async (manager) => {
      const lock = exerciceLockSql(exercice);
      await manager.query(lock.sql, lock.params);
      const [counts] = await manager.query<
        { total: number; ouvertes: number; horsPerimetre: number }[]
      >(
        `/* amortissements-verrouillage-controle */
         SELECT count(*)::int AS total,
                count(*) FILTER (WHERE NOT a.verrouille)::int AS ouvertes,
                count(*) FILTER (
                  WHERE s.id IS NULL OR NOT (s.id = ANY($2::uuid[]))
                )::int AS "horsPerimetre"
         FROM amortissements_biens a
         LEFT JOIN biens_immos b ON b.id = a.bien_id
         LEFT JOIN emplacements e ON e.id = b.emplacement_id
         LEFT JOIN zones z ON z.id = e.zone_id
         LEFT JOIN localisations l ON l.id = z.localisation_id
         LEFT JOIN sites s ON s.id = l.site_id
         WHERE a.exercice = $1 AND a.deleted_at IS NULL`,
        [exercice, scope.tous ? [] : [...scope.siteIds]],
      );
      if (!counts || counts.total === 0) {
        throw unprocessable(
          `Aucune ligne d’amortissement n’existe pour l’exercice ${exercice}.`,
          { code: 'EXERCICE_VIDE', exercice },
        );
      }
      if (!scope.tous && counts.horsPerimetre > 0) {
        throw guardViolationToException({
          status: HttpStatus.FORBIDDEN,
          code: 'PERIMETRE_INSUFFISANT',
          message:
            'Le verrouillage porte sur tout l’exercice : il est réservé aux utilisateurs dont les sites couvrent toutes ses lignes.',
          details: { exercice },
        });
      }
      let locked = 0;
      if (counts.ouvertes > 0) {
        const [updated] = await manager.query<{ locked: number }[]>(
          `/* amortissements-verrouillage */
           WITH locked AS (
             UPDATE amortissements_biens
             SET verrouille = true, updated_at = now(), updated_by = $2::uuid
             WHERE exercice = $1 AND deleted_at IS NULL AND NOT verrouille
             RETURNING id
           )
           SELECT count(*)::int AS locked FROM locked`,
          [exercice, actor.userId],
        );
        locked = updated?.locked ?? 0;
      }
      return {
        exercice,
        verrouilles: locked,
        dejaVerrouilles: counts.total - counts.ouvertes,
        total: counts.total,
      };
    });
    this.logger.log({
      msg: 'Exercice d’amortissement verrouillé',
      userId: actor.userId,
      exercice,
      verrouilles: result.verrouilles,
      dejaVerrouilles: result.dejaVerrouilles,
    });
    return result;
  }
}
