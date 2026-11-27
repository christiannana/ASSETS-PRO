import { Check, Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { enumCheck } from '../../../database/sql.util';
import { SettingType } from '../enums/setting-type.enum';

@Entity('parametres')
@Index('uq_parametres_cle', { synchronize: false })
@Check('chk_parametres_type', enumCheck('type', SettingType))
@Check('chk_parametres_cle_format', `"cle" ~ '^[a-z0-9_]+$'`)
export class Setting extends BaseEntity {
  @Column({ name: 'cle', type: 'varchar', length: 100 })
  cle!: string;

  @Column({ name: 'valeur', type: 'jsonb' })
  valeur!: unknown;

  @Column({ name: 'type', type: 'varchar', length: 10 })
  type!: SettingType;

  @Column({ name: 'description', type: 'text', nullable: true })
  description!: string | null;

  @Column({ name: 'modifiable', type: 'boolean', default: true })
  modifiable!: boolean;
}
