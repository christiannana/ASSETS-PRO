import { Exclude } from 'class-transformer';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { Department } from '../../departments/entities/department.entity';

@Entity('users')
@Index('uq_users_email', { synchronize: false })
@Index('uq_users_matricule', { synchronize: false })
@Check('chk_users_tentatives_echec', '"tentatives_echec" >= 0')
export class User extends BaseEntity {
  @Column({ name: 'matricule', type: 'varchar', length: 30, nullable: true })
  matricule!: string | null;

  @Column({ name: 'nom', type: 'varchar', length: 100 })
  nom!: string;

  @Column({ name: 'prenom', type: 'varchar', length: 100 })
  prenom!: string;

  @Column({ name: 'email', type: 'varchar', length: 150 })
  email!: string;

  @Column({ name: 'telephone', type: 'varchar', length: 30, nullable: true })
  telephone!: string | null;

  @Exclude()
  @Column({
    name: 'mot_de_passe_hash',
    type: 'varchar',
    length: 255,
    select: false,
  })
  motDePasseHash!: string;

  @Index()
  @Column({ name: 'service_id', type: 'uuid', nullable: true })
  serviceId!: string | null;

  @ManyToOne(() => Department, {
    nullable: true,
    onDelete: 'NO ACTION',
    deferrable: 'INITIALLY DEFERRED',
  })
  @JoinColumn({ name: 'service_id' })
  service?: Department | null;

  @Column({ name: 'actif', type: 'boolean', default: true })
  actif!: boolean;

  @Column({ name: 'doit_changer_mdp', type: 'boolean', default: true })
  doitChangerMdp!: boolean;

  @Column({ name: 'derniere_connexion', type: 'timestamptz', nullable: true })
  derniereConnexion!: Date | null;

  @Column({ name: 'tentatives_echec', type: 'integer', default: 0 })
  tentativesEchec!: number;

  @Column({ name: 'verrouille_jusqu_a', type: 'timestamptz', nullable: true })
  verrouilleJusquA!: Date | null;
}
