import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { enumCheck } from '../../../database/sql.util';
import { User } from '../../users/entities/user.entity';
import { ImportMode, ImportStatus, ImportType } from '../enums/import.enums';

@Entity('import_jobs')
@Check('chk_import_jobs_type', enumCheck('type', ImportType))
@Check('chk_import_jobs_statut', enumCheck('statut', ImportStatus))
@Check('chk_import_jobs_mode', enumCheck('mode', ImportMode))
@Check(
  'chk_import_jobs_compteurs',
  '"total_lignes" >= 0 AND "lignes_ok" >= 0 AND "lignes_erreur" >= 0',
)
export class ImportJob extends BaseEntity {
  @Column({ name: 'type', type: 'varchar', length: 20 })
  type!: ImportType;

  @Column({ name: 'nom_fichier', type: 'varchar', length: 255 })
  nomFichier!: string;

  @Index()
  @Column({
    name: 'statut',
    type: 'varchar',
    length: 20,
    default: ImportStatus.EN_COURS,
  })
  statut!: ImportStatus;

  @Column({ name: 'total_lignes', type: 'integer', default: 0 })
  totalLignes!: number;

  @Column({ name: 'lignes_ok', type: 'integer', default: 0 })
  lignesOk!: number;

  @Column({ name: 'lignes_erreur', type: 'integer', default: 0 })
  lignesErreur!: number;

  @Column({
    name: 'rapport_erreurs',
    type: 'jsonb',
    default: () => "'[]'",
  })
  rapportErreurs!: unknown[];

  @Column({ name: 'mode', type: 'varchar', length: 20 })
  mode!: ImportMode;

  @Index()
  @Column({ name: 'lance_par', type: 'uuid' })
  lancePar!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'lance_par' })
  lanceParUtilisateur?: User;

  @Column({ name: 'termine_le', type: 'timestamptz', nullable: true })
  termineLe!: Date | null;
}
