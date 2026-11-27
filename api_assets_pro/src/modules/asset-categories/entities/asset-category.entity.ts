import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { DepreciationMethod } from '../../../common/enums/depreciation-method.enum';
import { BaseEntity } from '../../../database/base.entity';
import { enumCheck } from '../../../database/sql.util';
import { AssetFamily } from '../../asset-families/entities/asset-family.entity';

@Entity('categorie_biens')
@Index('uq_categorie_biens_code', { synchronize: false })
@Index('uq_categorie_biens_prefixe_code', { synchronize: false })
@Check(
  'chk_categorie_biens_prefixe_code',
  `"prefixe_code" ~ '^[A-Z0-9]{2,10}$'`,
)
@Check(
  'chk_categorie_biens_mode_amortissement_defaut',
  enumCheck('mode_amortissement_defaut', DepreciationMethod),
)
@Check(
  'chk_categorie_biens_duree_defaut',
  '"duree_amortissement_defaut_mois" > 0',
)
@Check(
  'chk_categorie_biens_taux_defaut',
  '"taux_defaut" >= 0 AND "taux_defaut" <= 100',
)
@Check(
  'chk_categorie_biens_amortissable_mode',
  `"amortissable" OR "mode_amortissement_defaut" = 'NON_AMORTISSABLE'`,
)
export class AssetCategory extends BaseEntity {
  @Column({ name: 'code', type: 'varchar', length: 30 })
  code!: string;

  @Column({ name: 'libelle', type: 'varchar', length: 150 })
  libelle!: string;

  @Index()
  @Column({ name: 'famille_id', type: 'uuid' })
  familleId!: string;

  @ManyToOne(() => AssetFamily, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'famille_id' })
  famille?: AssetFamily;

  @Column({ name: 'prefixe_code', type: 'varchar', length: 10 })
  prefixeCode!: string;

  @Column({ name: 'amortissable', type: 'boolean', default: true })
  amortissable!: boolean;

  @Column({
    name: 'mode_amortissement_defaut',
    type: 'varchar',
    length: 20,
    default: DepreciationMethod.LINEAIRE,
  })
  modeAmortissementDefaut!: DepreciationMethod;

  @Column({
    name: 'duree_amortissement_defaut_mois',
    type: 'integer',
    nullable: true,
  })
  dureeAmortissementDefautMois!: number | null;

  @Column({
    name: 'taux_defaut',
    type: 'numeric',
    precision: 7,
    scale: 4,
    nullable: true,
  })
  tauxDefaut!: string | null;
}
