import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';

@Entity('fournisseurs')
@Index('uq_fournisseurs_code', { synchronize: false })
export class Supplier extends BaseEntity {
  @Column({ name: 'code', type: 'varchar', length: 30 })
  code!: string;

  @Column({ name: 'raison_sociale', type: 'varchar', length: 200 })
  raisonSociale!: string;

  @Column({ name: 'contact_nom', type: 'varchar', length: 150, nullable: true })
  contactNom!: string | null;

  @Column({ name: 'telephone', type: 'varchar', length: 30, nullable: true })
  telephone!: string | null;

  @Column({ name: 'email', type: 'varchar', length: 150, nullable: true })
  email!: string | null;

  @Column({ name: 'adresse', type: 'varchar', length: 255, nullable: true })
  adresse!: string | null;

  @Column({ name: 'actif', type: 'boolean', default: true })
  actif!: boolean;
}
