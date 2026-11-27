import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { Site } from '../../sites/entities/site.entity';
import { User } from '../../users/entities/user.entity';

@Entity('services')
@Index('uq_services_code', { synchronize: false })
@Check('chk_services_parent_id', '"parent_id" <> "id"')
export class Department extends BaseEntity {
  @Column({ name: 'code', type: 'varchar', length: 30 })
  code!: string;

  @Column({ name: 'nom', type: 'varchar', length: 150 })
  nom!: string;

  @Index()
  @Column({ name: 'parent_id', type: 'uuid', nullable: true })
  parentId!: string | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'parent_id' })
  parent?: Department | null;

  @Index()
  @Column({ name: 'responsable_id', type: 'uuid', nullable: true })
  responsableId!: string | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'NO ACTION',
    deferrable: 'INITIALLY DEFERRED',
  })
  @JoinColumn({ name: 'responsable_id' })
  responsable?: User | null;

  @Index()
  @Column({ name: 'site_id', type: 'uuid', nullable: true })
  siteId!: string | null;

  @ManyToOne(() => Site, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'site_id' })
  site?: Site | null;

  @Column({ name: 'actif', type: 'boolean', default: true })
  actif!: boolean;
}
