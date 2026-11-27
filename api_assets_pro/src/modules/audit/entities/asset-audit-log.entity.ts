import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { enumCheck } from '../../../database/sql.util';
import { UUID_V7_DEFAULT } from '../../../database/uuid';
import { Asset } from '../../assets/entities/asset.entity';
import { User } from '../../users/entities/user.entity';
import { AuditAction } from '../enums/audit-action.enum';

/**
 * Append-only journal: a database trigger rejects every UPDATE and DELETE,
 * hence no updated_at / deleted_at / version columns.
 */
@Entity('journal_audit_biens')
@Index('idx_journal_audit_biens_bien_id_created_at', { synchronize: false })
@Check('chk_journal_audit_biens_action', enumCheck('action', AuditAction))
export class AssetAuditLog {
  @PrimaryColumn('uuid', { default: () => UUID_V7_DEFAULT })
  id!: string;

  @Column({ name: 'bien_id', type: 'uuid' })
  bienId!: string;

  @ManyToOne(() => Asset, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'bien_id' })
  bien?: Asset;

  @Index()
  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user?: User | null;

  @Index()
  @Column({ name: 'action', type: 'varchar', length: 30 })
  action!: AuditAction;

  @Column({ name: 'anciennes_valeurs', type: 'jsonb', nullable: true })
  anciennesValeurs!: Record<string, unknown> | null;

  @Column({ name: 'nouvelles_valeurs', type: 'jsonb', nullable: true })
  nouvellesValeurs!: Record<string, unknown> | null;

  @Column({
    name: 'champs_modifies',
    type: 'text',
    array: true,
    nullable: true,
  })
  champsModifies!: string[] | null;

  @Index()
  @Column({
    name: 'reference_externe',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  referenceExterne!: string | null;

  @Column({ name: 'ip', type: 'varchar', length: 45, nullable: true })
  ip!: string | null;

  @Column({ name: 'user_agent', type: 'varchar', length: 500, nullable: true })
  userAgent!: string | null;

  @Index()
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
