import { Check, Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { enumCheck } from '../../../database/sql.util';
import { AssetNature } from '../enums/asset-nature.enum';

@Entity('famille_biens')
@Index('uq_famille_biens_code', { synchronize: false })
@Check('chk_famille_biens_nature', enumCheck('nature', AssetNature))
export class AssetFamily extends BaseEntity {
  @Column({ name: 'code', type: 'varchar', length: 30 })
  code!: string;

  @Column({ name: 'libelle', type: 'varchar', length: 150 })
  libelle!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description!: string | null;

  @Column({ name: 'nature', type: 'varchar', length: 30 })
  nature!: AssetNature;
}
