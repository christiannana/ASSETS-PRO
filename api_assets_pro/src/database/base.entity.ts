import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UUID_V7_DEFAULT } from './uuid';

/**
 * Common columns without soft delete. Used by child rows replaced as a whole
 * (inventory lines, transfer lines, campaign scopes/agents) and technical tables.
 */
export abstract class TrackedEntity {
  @PrimaryColumn('uuid', { default: () => UUID_V7_DEFAULT })
  id!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy!: string | null;

  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy!: string | null;
}

/** Common columns of business tables (section 3.3), including soft delete. */
export abstract class BaseEntity extends TrackedEntity {
  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt!: Date | null;
}


