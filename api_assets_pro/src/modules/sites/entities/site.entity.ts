import { Check, Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';

@Entity('sites')
@Index('uq_sites_code', { synchronize: false })
@Check('chk_sites_latitude', '"latitude" BETWEEN -90 AND 90')
@Check('chk_sites_longitude', '"longitude" BETWEEN -180 AND 180')
export class Site extends BaseEntity {
  @Column({ name: 'code', type: 'varchar', length: 30 })
  code!: string;

  @Column({ name: 'nom', type: 'varchar', length: 150 })
  nom!: string;

  @Column({ name: 'adresse', type: 'varchar', length: 255, nullable: true })
  adresse!: string | null;

  @Column({ name: 'ville', type: 'varchar', length: 100, nullable: true })
  ville!: string | null;

  @Column({ name: 'pays', type: 'varchar', length: 100, nullable: true })
  pays!: string | null;

  @Column({
    name: 'latitude',
    type: 'numeric',
    precision: 9,
    scale: 6,
    nullable: true,
  })
  latitude!: string | null;

  @Column({
    name: 'longitude',
    type: 'numeric',
    precision: 9,
    scale: 6,
    nullable: true,
  })
  longitude!: string | null;

  @Column({ name: 'actif', type: 'boolean', default: true })
  actif!: boolean;
}
