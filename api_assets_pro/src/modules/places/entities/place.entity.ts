import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { enumCheck } from '../../../database/sql.util';
import { Zone } from '../../zones/entities/zone.entity';
import { PlaceType } from '../enums/place-type.enum';

@Entity('emplacements')
@Index('uq_emplacements_zone_id_code', { synchronize: false })
@Check('chk_emplacements_type', enumCheck('type', PlaceType))
@Check('chk_emplacements_capacite', '"capacite" >= 0')
export class Place extends BaseEntity {
  @Column({ name: 'code', type: 'varchar', length: 30 })
  code!: string;

  @Column({ name: 'nom', type: 'varchar', length: 150 })
  nom!: string;

  @Column({
    name: 'type',
    type: 'varchar',
    length: 20,
    default: PlaceType.BUREAU,
  })
  type!: PlaceType;

  @Index()
  @Column({ name: 'zone_id', type: 'uuid' })
  zoneId!: string;

  @ManyToOne(() => Zone, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'zone_id' })
  zone?: Zone;

  @Column({ name: 'capacite', type: 'integer', nullable: true })
  capacite!: number | null;
}
