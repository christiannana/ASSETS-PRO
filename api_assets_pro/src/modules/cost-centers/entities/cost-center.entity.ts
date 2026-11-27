import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';

@Entity('centres_couts')
@Index('uq_centres_couts_code', { synchronize: false })
export class CostCenter extends BaseEntity {
  @Column({ name: 'code', type: 'varchar', length: 30 })
  code!: string;

  @Column({ name: 'libelle', type: 'varchar', length: 150 })
  libelle!: string;

  @Column({ name: 'actif', type: 'boolean', default: true })
  actif!: boolean;
}
