import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  VersionColumn,
} from 'typeorm';
import { DepreciationMethod } from '../../../common/enums/depreciation-method.enum';
import { BaseEntity } from '../../../database/base.entity';
import { enumCheck } from '../../../database/sql.util';
import { AssetCategory } from '../../asset-categories/entities/asset-category.entity';
import { CostCenter } from '../../cost-centers/entities/cost-center.entity';
import { Department } from '../../departments/entities/department.entity';
import { Place } from '../../places/entities/place.entity';
import { Supplier } from '../../suppliers/entities/supplier.entity';
import { User } from '../../users/entities/user.entity';
import { AssetCondition, AssetStatus } from '../enums/asset.enums';

@Entity('biens_immos')
@Index('uq_biens_immos_code_bien', { synchronize: false })
@Index('idx_biens_immos_designation_trgm', { synchronize: false })
@Index('uq_biens_immos_marque_numero_serie', { synchronize: false })
@Check('chk_biens_immos_etat', enumCheck('etat', AssetCondition))
@Check('chk_biens_immos_statut', enumCheck('statut', AssetStatus))
@Check(
  'chk_biens_immos_mode_amortissement',
  enumCheck('mode_amortissement', DepreciationMethod),
)
@Check('chk_biens_immos_valeur_acquisition', '"valeur_acquisition" >= 0')
@Check(
  'chk_biens_immos_valeur_residuelle',
  '"valeur_residuelle" >= 0 AND "valeur_residuelle" <= "valeur_acquisition"',
)
@Check('chk_biens_immos_valeur_cession', '"valeur_cession" >= 0')
@Check('chk_biens_immos_duree_amortissement', '"duree_amortissement_mois" > 0')
@Check(
  'chk_biens_immos_taux_amortissement',
  '"taux_amortissement" >= 0 AND "taux_amortissement" <= 100',
)
@Check('chk_biens_immos_coefficient_degressif', '"coefficient_degressif" > 0')
@Check('chk_biens_immos_devise', `"devise" ~ '^[A-Z]{3}$'`)
@Check('chk_biens_immos_bien_parent_id', '"bien_parent_id" <> "id"')
export class Asset extends BaseEntity {
  @Column({ name: 'code_bien', type: 'varchar', length: 40 })
  codeBien!: string;

  @Column({ name: 'designation', type: 'varchar', length: 255 })
  designation!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description!: string | null;

  @Column({ name: 'url_photo', type: 'varchar', length: 2000, nullable: true })
  urlPhoto!: string | null;

  @Index()
  @Column({ name: 'categorie_id', type: 'uuid' })
  categorieId!: string;

  @ManyToOne(() => AssetCategory, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'categorie_id' })
  categorie?: AssetCategory;

  @Index()
  @Column({ name: 'emplacement_id', type: 'uuid', nullable: true })
  emplacementId!: string | null;

  @ManyToOne(() => Place, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'emplacement_id' })
  emplacement?: Place | null;

  @Index()
  @Column({ name: 'service_id', type: 'uuid', nullable: true })
  serviceId!: string | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'service_id' })
  service?: Department | null;

  @Index()
  @Column({ name: 'centre_cout_id', type: 'uuid', nullable: true })
  centreCoutId!: string | null;

  @ManyToOne(() => CostCenter, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'centre_cout_id' })
  centreCout?: CostCenter | null;

  @Index()
  @Column({ name: 'responsable_id', type: 'uuid', nullable: true })
  responsableId!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'responsable_id' })
  responsable?: User | null;

  @Index()
  @Column({ name: 'bien_parent_id', type: 'uuid', nullable: true })
  bienParentId!: string | null;

  @ManyToOne(() => Asset, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'bien_parent_id' })
  bienParent?: Asset | null;

  @Column({
    name: 'etat',
    type: 'varchar',
    length: 20,
    default: AssetCondition.NEUF,
  })
  etat!: AssetCondition;

  @Index()
  @Column({
    name: 'statut',
    type: 'varchar',
    length: 20,
    default: AssetStatus.EN_STOCK,
  })
  statut!: AssetStatus;

  @Column({ name: 'marque', type: 'varchar', length: 100, nullable: true })
  marque!: string | null;

  @Column({ name: 'modele', type: 'varchar', length: 100, nullable: true })
  modele!: string | null;

  @Index()
  @Column({
    name: 'numero_serie',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  numeroSerie!: string | null;

  @Index()
  @Column({ name: 'fournisseur_id', type: 'uuid', nullable: true })
  fournisseurId!: string | null;

  @ManyToOne(() => Supplier, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'fournisseur_id' })
  fournisseur?: Supplier | null;

  @Column({
    name: 'numero_facture',
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  numeroFacture!: string | null;

  @Column({
    name: 'numero_bon_commande',
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  numeroBonCommande!: string | null;

  @Column({ name: 'date_acquisition', type: 'date' })
  dateAcquisition!: string;

  @Column({ name: 'date_mise_en_service', type: 'date', nullable: true })
  dateMiseEnService!: string | null;

  @Column({
    name: 'valeur_acquisition',
    type: 'numeric',
    precision: 18,
    scale: 2,
  })
  valeurAcquisition!: string;

  @Column({ name: 'devise', type: 'char', length: 3 })
  devise!: string;

  @Column({
    name: 'valeur_residuelle',
    type: 'numeric',
    precision: 18,
    scale: 2,
    default: 0,
  })
  valeurResiduelle!: string;

  @Column({ name: 'mode_amortissement', type: 'varchar', length: 20 })
  modeAmortissement!: DepreciationMethod;

  @Column({ name: 'duree_amortissement_mois', type: 'integer', nullable: true })
  dureeAmortissementMois!: number | null;

  @Column({
    name: 'taux_amortissement',
    type: 'numeric',
    precision: 7,
    scale: 4,
    nullable: true,
  })
  tauxAmortissement!: string | null;

  @Column({
    name: 'coefficient_degressif',
    type: 'numeric',
    precision: 5,
    scale: 2,
    nullable: true,
  })
  coefficientDegressif!: string | null;

  @Column({ name: 'garantie_fin', type: 'date', nullable: true })
  garantieFin!: string | null;

  @Column({ name: 'date_sortie', type: 'date', nullable: true })
  dateSortie!: string | null;

  @Column({
    name: 'motif_sortie',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  motifSortie!: string | null;

  @Column({
    name: 'valeur_cession',
    type: 'numeric',
    precision: 18,
    scale: 2,
    nullable: true,
  })
  valeurCession!: string | null;

  @Column({
    name: 'attributs_specifiques',
    type: 'jsonb',
    default: () => "'{}'",
  })
  attributsSpecifiques!: Record<string, unknown>;

  @VersionColumn({ name: 'version', default: 1 })
  version!: number;
}
