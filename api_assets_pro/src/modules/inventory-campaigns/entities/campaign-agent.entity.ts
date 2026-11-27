import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TrackedEntity } from '../../../database/base.entity';
import { enumCheck } from '../../../database/sql.util';
import { User } from '../../users/entities/user.entity';
import { Zone } from '../../zones/entities/zone.entity';
import { CampaignRole } from '../enums/inventory.enums';
import { InventoryCampaign } from './inventory-campaign.entity';

@Entity('campagnes_agents')
@Index('uq_campagnes_agents_campagne_id_user_id_zone_id', {
  synchronize: false,
})
@Check(
  'chk_campagnes_agents_role_campagne',
  enumCheck('role_campagne', CampaignRole),
)
export class CampaignAgent extends TrackedEntity {
  @Column({ name: 'campagne_id', type: 'uuid' })
  campagneId!: string;

  @ManyToOne(() => InventoryCampaign, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'campagne_id' })
  campagne?: InventoryCampaign;

  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Index()
  @Column({ name: 'zone_id', type: 'uuid', nullable: true })
  zoneId!: string | null;

  @ManyToOne(() => Zone, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'zone_id' })
  zone?: Zone | null;

  @Column({
    name: 'role_campagne',
    type: 'varchar',
    length: 20,
    default: CampaignRole.AGENT,
  })
  roleCampagne!: CampaignRole;
}
