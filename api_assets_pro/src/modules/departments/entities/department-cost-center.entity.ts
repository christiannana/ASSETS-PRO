import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { CostCenter } from '../../cost-centers/entities/cost-center.entity';
import { Department } from './department.entity';

@Entity('services_centres_couts')
@Index('uq_services_centres_couts_principal', { synchronize: false })
export class DepartmentCostCenter {
  @PrimaryColumn({ name: 'service_id', type: 'uuid' })
  serviceId!: string;

  @Index()
  @PrimaryColumn({ name: 'centre_cout_id', type: 'uuid' })
  centreCoutId!: string;

  @ManyToOne(() => Department, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'service_id' })
  service?: Department;

  @ManyToOne(() => CostCenter, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'centre_cout_id' })
  centreCout?: CostCenter;

  @Column({ name: 'principal', type: 'boolean', default: false })
  principal!: boolean;
}
