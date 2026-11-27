import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';

@Entity('roles')
@Index('uq_roles_code', { synchronize: false })
export class Role extends BaseEntity {
  @Column({ name: 'code', type: 'varchar', length: 50 })
  code!: string;

  @Column({ name: 'libelle', type: 'varchar', length: 150 })
  libelle!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description!: string | null;

  @Column({ name: 'systeme', type: 'boolean', default: false })
  systeme!: boolean;
}
