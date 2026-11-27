import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { Location } from '../../locations/entities/location.entity';

@Entity('zones')
@Index('uq_zones_localisation_id_code', { synchronize: false })
export class Zone extends BaseEntity {
  @Column({ name: 'code', type: 'varchar', length: 30 })
  code!: string;

  @Column({ name: 'nom', type: 'varchar', length: 150 })
  nom!: string;

  @Index()
  @Column({ name: 'localisation_id', type: 'uuid' })
  localisationId!: string;

  @ManyToOne(() => Location, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'localisation_id' })
  localisation?: Location;
}
