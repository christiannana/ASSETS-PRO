import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { enumCheck } from '../../../database/sql.util';
import { Site } from '../../sites/entities/site.entity';
import { LocationType } from '../enums/location-type.enum';

@Entity('localisations')
@Index('uq_localisations_site_id_code', { synchronize: false })
@Check('chk_localisations_type', enumCheck('type', LocationType))
export class Location extends BaseEntity {
  @Column({ name: 'code', type: 'varchar', length: 30 })
  code!: string;

  @Column({ name: 'nom', type: 'varchar', length: 150 })
  nom!: string;

  @Column({
    name: 'type',
    type: 'varchar',
    length: 20,
    default: LocationType.BATIMENT,
  })
  type!: LocationType;

  @Index()
  @Column({ name: 'site_id', type: 'uuid' })
  siteId!: string;

  @ManyToOne(() => Site, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'site_id' })
  site?: Site;
}
