import { Check, Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';

@Entity('permissions')
@Index('uq_permissions_code', { synchronize: false })
@Check('chk_permissions_code_format', `"code" ~ '^[a-z0-9-]+:[a-z0-9-]+$'`)
export class Permission extends BaseEntity {
  @Column({ name: 'code', type: 'varchar', length: 100 })
  code!: string;

  @Column({ name: 'libelle', type: 'varchar', length: 150 })
  libelle!: string;

  @Column({ name: 'module', type: 'varchar', length: 50 })
  module!: string;
}
