import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AppliedDepreciationMethod } from '../../../common/enums/depreciation-method.enum';
import { BaseEntity } from '../../../database/base.entity';
import { enumCheck } from '../../../database/sql.util';
import { Asset } from '../../assets/entities/asset.entity';
import { User } from '../../users/entities/user.entity';

@Entity('amortissements_biens')
@Index('uq_amortissements_biens_bien_id_exercice', { synchronize: false })
@Check(
  'chk_amortissements_biens_mode',
  enumCheck('mode', AppliedDepreciationMethod),
)
@Check('chk_amortissements_biens_exercice', '"exercice" BETWEEN 1900 AND 2999')
@Check(
  'chk_amortissements_biens_periode',
  '"date_fin_periode" >= "date_debut_periode"',
)
@Check(
  'chk_amortissements_biens_montants',
  '"base_amortissable" >= 0 AND "dotation" >= 0 AND "cumul_amortissements" >= 0 AND "valeur_nette_comptable" >= 0',
)
export class AssetDepreciation extends BaseEntity {
  @Index()
  @Column({ name: 'bien_id', type: 'uuid' })
  bienId!: string;

  @ManyToOne(() => Asset, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'bien_id' })
  bien?: Asset;

  @Index()
  @Column({ name: 'exercice', type: 'integer' })
  exercice!: number;

  @Column({ name: 'date_debut_periode', type: 'date' })
  dateDebutPeriode!: string;

  @Column({ name: 'date_fin_periode', type: 'date' })
  dateFinPeriode!: string;

  @Column({
    name: 'base_amortissable',
    type: 'numeric',
    precision: 18,
    scale: 2,
  })
  baseAmortissable!: string;

  @Column({ name: 'dotation', type: 'numeric', precision: 18, scale: 2 })
  dotation!: string;

  @Column({
    name: 'cumul_amortissements',
    type: 'numeric',
    precision: 18,
    scale: 2,
  })
  cumulAmortissements!: string;

  @Column({
    name: 'valeur_nette_comptable',
    type: 'numeric',
    precision: 18,
    scale: 2,
  })
  valeurNetteComptable!: string;

  @Column({ name: 'mode', type: 'varchar', length: 20 })
  mode!: AppliedDepreciationMethod;

  @Column({ name: 'calcule_le', type: 'timestamptz', default: () => 'now()' })
  calculeLe!: Date;

  @Index()
  @Column({ name: 'calcule_par', type: 'uuid', nullable: true })
  calculePar!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'calcule_par' })
  calculeParUtilisateur?: User | null;

  @Column({ name: 'verrouille', type: 'boolean', default: false })
  verrouille!: boolean;
}
