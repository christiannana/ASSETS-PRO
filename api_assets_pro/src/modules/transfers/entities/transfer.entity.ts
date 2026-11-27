import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  VersionColumn,
} from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { enumCheck } from '../../../database/sql.util';
import { Department } from '../../departments/entities/department.entity';
import { Place } from '../../places/entities/place.entity';
import { User } from '../../users/entities/user.entity';
import { TransferStatus, TransferType } from '../enums/transfer.enums';

@Entity('transferts_biens')
@Index('uq_transferts_biens_reference', { synchronize: false })
@Check('chk_transferts_biens_type', enumCheck('type', TransferType))
@Check('chk_transferts_biens_statut', enumCheck('statut', TransferStatus))
@Check('chk_transferts_biens_valideur', '"valideur_id" <> "demandeur_id"')
export class Transfer extends BaseEntity {
  @Column({ name: 'reference', type: 'varchar', length: 30 })
  reference!: string;

  @Column({ name: 'type', type: 'varchar', length: 20 })
  type!: TransferType;

  @Index()
  @Column({
    name: 'statut',
    type: 'varchar',
    length: 20,
    default: TransferStatus.BROUILLON,
  })
  statut!: TransferStatus;

  @Index()
  @Column({ name: 'service_source_id', type: 'uuid', nullable: true })
  serviceSourceId!: string | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'service_source_id' })
  serviceSource?: Department | null;

  @Index()
  @Column({ name: 'service_destination_id', type: 'uuid', nullable: true })
  serviceDestinationId!: string | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'service_destination_id' })
  serviceDestination?: Department | null;

  @Index()
  @Column({ name: 'emplacement_destination_id', type: 'uuid', nullable: true })
  emplacementDestinationId!: string | null;

  @ManyToOne(() => Place, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'emplacement_destination_id' })
  emplacementDestination?: Place | null;

  @Index()
  @Column({ name: 'responsable_destination_id', type: 'uuid', nullable: true })
  responsableDestinationId!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'responsable_destination_id' })
  responsableDestination?: User | null;

  @Column({ name: 'motif', type: 'text', nullable: true })
  motif!: string | null;

  @Index()
  @Column({ name: 'demandeur_id', type: 'uuid' })
  demandeurId!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'demandeur_id' })
  demandeur?: User;

  @Index()
  @Column({ name: 'valideur_id', type: 'uuid', nullable: true })
  valideurId!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'valideur_id' })
  valideur?: User | null;

  @Column({ name: 'date_demande', type: 'timestamptz', default: () => 'now()' })
  dateDemande!: Date;

  @Column({ name: 'date_validation', type: 'timestamptz', nullable: true })
  dateValidation!: Date | null;

  @Column({ name: 'date_execution', type: 'timestamptz', nullable: true })
  dateExecution!: Date | null;

  @Column({ name: 'commentaire_validation', type: 'text', nullable: true })
  commentaireValidation!: string | null;

  @VersionColumn({ name: 'version', default: 1 })
  version!: number;
}
