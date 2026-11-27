import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { enumCheck } from '../../../database/sql.util';
import { Asset } from '../../assets/entities/asset.entity';
import { BarcodeType } from '../enums/barcode-type.enum';

@Entity('codes_barres')
@Index('uq_codes_barres_bien_id_actif', { synchronize: false })
@Check('chk_codes_barres_type', enumCheck('type', BarcodeType))
@Check(
  'chk_codes_barres_desactivation',
  '"actif" OR "desactive_le" IS NOT NULL',
)
export class Barcode extends BaseEntity {
  @Index()
  @Column({ name: 'bien_id', type: 'uuid' })
  bienId!: string;

  @ManyToOne(() => Asset, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'bien_id' })
  bien?: Asset;

  @Index('uq_codes_barres_valeur', { unique: true })
  @Column({ name: 'valeur', type: 'varchar', length: 255 })
  valeur!: string;

  @Column({
    name: 'type',
    type: 'varchar',
    length: 10,
    default: BarcodeType.CODE128,
  })
  type!: BarcodeType;

  @Column({ name: 'actif', type: 'boolean', default: true })
  actif!: boolean;

  @Column({ name: 'genere_le', type: 'timestamptz', default: () => 'now()' })
  genereLe!: Date;

  @Column({ name: 'desactive_le', type: 'timestamptz', nullable: true })
  desactiveLe!: Date | null;

  @Column({
    name: 'motif_desactivation',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  motifDesactivation!: string | null;
}
