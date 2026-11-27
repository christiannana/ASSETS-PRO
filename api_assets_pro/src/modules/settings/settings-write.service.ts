import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Paginated,
  paginateQuery,
} from '../../common/pagination/pagination.util';
import {
  conflict,
  notFound,
  unprocessable,
} from '../../common/referentials/http';
import { validateSettingValue } from '../../common/referentials/setting-values';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { SettingsQueryDto } from './dto/setting.dto';
import { Setting } from './entities/setting.entity';
import { SettingResponse, toSettingResponse } from './setting.mapper';
import { SettingsService } from './settings.service';

const KEY_PATTERN = /^[a-z0-9_]+$/;

@Injectable()
export class SettingsWriteService {
  private readonly logger = new Logger(SettingsWriteService.name);

  constructor(
    @InjectRepository(Setting)
    private readonly settings: Repository<Setting>,
    private readonly cache: SettingsService,
  ) {}

  findAll(query: SettingsQueryDto): Promise<Paginated<SettingResponse>> {
    const qb = this.settings.createQueryBuilder('parametre');
    if (query.search) {
      qb.andWhere(
        `(parametre.cle ILIKE :search ESCAPE '\\' OR parametre.description ILIKE :search ESCAPE '\\')`,
        {
          search: `%${query.search.replace(/[\\%_]/g, (char) => `\\${char}`)}%`,
        },
      );
    }
    if (query.cle) {
      qb.andWhere('parametre.cle = :cle', { cle: query.cle });
    }
    return paginateQuery(
      qb,
      query,
      {
        sortableFields: {
          cle: 'parametre.cle',
          updatedAt: 'parametre.updatedAt',
        },
        defaultSort: [{ column: 'parametre.cle', direction: 'ASC' }],
      },
      toSettingResponse,
    );
  }

  async findOne(cle: string): Promise<SettingResponse> {
    return toSettingResponse(await this.getOrFail(cle));
  }

  async update(
    cle: string,
    valeur: unknown,
    actor: AuthenticatedUser,
  ): Promise<SettingResponse> {
    const setting = await this.getOrFail(cle);
    if (!setting.modifiable) {
      throw conflict(
        'PARAMETRE_NON_MODIFIABLE',
        'Ce paramètre ne peut pas être modifié.',
      );
    }
    const validated = validateSettingValue(cle, valeur);
    if (!validated.ok) {
      throw unprocessable(validated.message, { cle });
    }
    const ancienneValeur = setting.valeur;
    setting.valeur = validated.valeur;
    setting.updatedBy = actor.userId;
    await this.settings.save(setting);
    this.cache.invalidate(cle);
    this.logger.log({
      msg: 'Paramètre modifié',
      userId: actor.userId,
      cle,
      ancienneValeur,
      nouvelleValeur: validated.valeur,
    });
    return toSettingResponse(
      await this.settings.findOneByOrFail({ id: setting.id }),
    );
  }

  private async getOrFail(cle: string): Promise<Setting> {
    if (!KEY_PATTERN.test(cle)) {
      throw new BadRequestException('La clé de paramètre est invalide.');
    }
    const setting = await this.settings.findOneBy({ cle });
    if (!setting) {
      throw notFound('Paramètre introuvable.');
    }
    return setting;
  }
}
