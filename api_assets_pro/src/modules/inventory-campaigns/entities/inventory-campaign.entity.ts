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
import { User } from '../../users/entities/user.entity';
import { CampaignStatus } from '../enums/inventory.enums';

@Entity('campagnes_inventaire')
@Index('uq_campagnes_inventaire_code', { synchronize: false })
@Check('chk_campagnes_inventaire_statut', enumCheck('statut', CampaignStatus))
@Check('chk_campagnes_inventaire_dates', '"date_fin" >= "date_debut"')
export class InventoryCampaign extends BaseEntity {
  @Column({ name: 'code', type: 'varchar', length: 30 })
  code!: string;

  @Column({ name: 'libelle', type: 'varchar', length: 200 })
  libelle!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description!: string | null;

  @Column({ name: 'date_debut', type: 'date' })
  dateDebut!: string;

  @Column({ name: 'date_fin', type: 'date' })
  dateFin!: string;

  @Index()
  @Column({
    name: 'statut',
    type: 'varchar',
    length: 20,
    default: CampaignStatus.PLANIFIEE,
  })
  statut!: CampaignStatus;

  @Index()
  @Column({ name: 'responsable_id', type: 'uuid' })
  responsableId!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'responsable_id' })
  responsable?: User;

  @Column({ name: 'date_cloture', type: 'timestamptz', nullable: true })
  dateCloture!: Date | null;

  @Index()
  @Column({ name: 'cloture_par', type: 'uuid', nullable: true })
  cloturePar!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'cloture_par' })
  clotureParUtilisateur?: User | null;

  @VersionColumn({ name: 'version', default: 1 })
  version!: number;
}
