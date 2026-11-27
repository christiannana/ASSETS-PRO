import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TrackedEntity } from '../../../database/base.entity';
import { enumCheck } from '../../../database/sql.util';
import { Asset } from '../../assets/entities/asset.entity';
import { AssetCondition } from '../../assets/enums/asset.enums';
import { Document } from '../../documents/entities/document.entity';
import { Place } from '../../places/entities/place.entity';
import { User } from '../../users/entities/user.entity';
import { InventoryLineStatus } from '../enums/inventory.enums';
import { InventoryCampaign } from './inventory-campaign.entity';

@Entity('campagnes_inventaire_lignes')
@Index('uq_campagnes_inventaire_lignes_campagne_id_bien_id', {
  synchronize: false,
})
@Index('uq_campagnes_inventaire_lignes_campagne_id_code_scanne', {
  synchronize: false,
})
@Index('idx_campagnes_inventaire_lignes_campagne_id_statut_ligne', [
  'campagneId',
  'statutLigne',
])
@Check(
  'chk_campagnes_inventaire_lignes_statut_ligne',
  enumCheck('statut_ligne', InventoryLineStatus),
)
@Check(
  'chk_campagnes_inventaire_lignes_etat_constate',
  enumCheck('etat_constate', AssetCondition),
)
@Check(
  'chk_campagnes_inventaire_lignes_surplus',
  `"bien_id" IS NOT NULL OR ("statut_ligne" = 'SURPLUS' AND "code_scanne" IS NOT NULL)`,
)
export class InventoryLine extends TrackedEntity {
  @Column({ name: 'campagne_id', type: 'uuid' })
  campagneId!: string;

  @ManyToOne(() => InventoryCampaign, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'campagne_id' })
  campagne?: InventoryCampaign;

  @Index()
  @Column({ name: 'bien_id', type: 'uuid', nullable: true })
  bienId!: string | null;

  @ManyToOne(() => Asset, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'bien_id' })
  bien?: Asset | null;

  @Column({ name: 'code_scanne', type: 'varchar', length: 255, nullable: true })
  codeScanne!: string | null;

  @Index()
  @Column({ name: 'emplacement_theorique_id', type: 'uuid', nullable: true })
  emplacementTheoriqueId!: string | null;

  @ManyToOne(() => Place, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'emplacement_theorique_id' })
  emplacementTheorique?: Place | null;

  @Index()
  @Column({ name: 'emplacement_constate_id', type: 'uuid', nullable: true })
  emplacementConstateId!: string | null;

  @ManyToOne(() => Place, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'emplacement_constate_id' })
  emplacementConstate?: Place | null;

  @Column({
    name: 'etat_constate',
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  etatConstate!: AssetCondition | null;

  @Column({
    name: 'statut_ligne',
    type: 'varchar',
    length: 20,
    default: InventoryLineStatus.A_VERIFIER,
  })
  statutLigne!: InventoryLineStatus;

  @Index()
  @Column({ name: 'scanne_par', type: 'uuid', nullable: true })
  scannePar!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'scanne_par' })
  scanneParUtilisateur?: User | null;

  @Column({ name: 'scanne_le', type: 'timestamptz', nullable: true })
  scanneLe!: Date | null;

  @Column({ name: 'ecart_valide', type: 'boolean', default: false })
  ecartValide!: boolean;

  @Index()
  @Column({ name: 'ecart_valide_par', type: 'uuid', nullable: true })
  ecartValidePar!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'ecart_valide_par' })
  ecartValideParUtilisateur?: User | null;

  @Column({ name: 'ecart_valide_le', type: 'timestamptz', nullable: true })
  ecartValideLe!: Date | null;

  @Index()
  @Column({ name: 'ecart_applique_par', type: 'uuid', nullable: true })
  ecartAppliquePar!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'ecart_applique_par' })
  ecartAppliqueParUtilisateur?: User | null;

  /** Set once the gap has been applied (an applied line is frozen). */
  @Column({ name: 'ecart_applique_le', type: 'timestamptz', nullable: true })
  ecartAppliqueLe!: Date | null;

  @Column({ name: 'commentaire', type: 'text', nullable: true })
  commentaire!: string | null;

  @Index()
  @Column({ name: 'photo_document_id', type: 'uuid', nullable: true })
  photoDocumentId!: string | null;

  @ManyToOne(() => Document, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'photo_document_id' })
  photoDocument?: Document | null;
}
