import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TrackedEntity } from '../../../database/base.entity';
import { enumCheck } from '../../../database/sql.util';
import { Asset } from '../../assets/entities/asset.entity';
import { AssetCondition } from '../../assets/enums/asset.enums';
import { Department } from '../../departments/entities/department.entity';
import { Place } from '../../places/entities/place.entity';
import { User } from '../../users/entities/user.entity';
import { Transfer } from './transfer.entity';

@Entity('transferts_biens_lignes')
@Index(
  'uq_transferts_biens_lignes_transfert_id_bien_id',
  ['transfertId', 'bienId'],
  {
    unique: true,
  },
)
@Check(
  'chk_transferts_biens_lignes_etat_au_depart',
  enumCheck('etat_au_depart', AssetCondition),
)
export class TransferLine extends TrackedEntity {
  @Column({ name: 'transfert_id', type: 'uuid' })
  transfertId!: string;

  @ManyToOne(() => Transfer, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'transfert_id' })
  transfert?: Transfer;

  @Index()
  @Column({ name: 'bien_id', type: 'uuid' })
  bienId!: string;

  @ManyToOne(() => Asset, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'bien_id' })
  bien?: Asset;

  @Index()
  @Column({ name: 'emplacement_source_id', type: 'uuid', nullable: true })
  emplacementSourceId!: string | null;

  @ManyToOne(() => Place, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'emplacement_source_id' })
  emplacementSource?: Place | null;

  @Index()
  @Column({ name: 'service_source_id', type: 'uuid', nullable: true })
  serviceSourceId!: string | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'service_source_id' })
  serviceSource?: Department | null;

  @Index()
  @Column({ name: 'responsable_source_id', type: 'uuid', nullable: true })
  responsableSourceId!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'responsable_source_id' })
  responsableSource?: User | null;

  @Column({
    name: 'etat_au_depart',
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  etatAuDepart!: AssetCondition | null;

  @Column({ name: 'observation', type: 'text', nullable: true })
  observation!: string | null;
}
