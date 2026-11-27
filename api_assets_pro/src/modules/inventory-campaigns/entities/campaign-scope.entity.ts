import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TrackedEntity } from '../../../database/base.entity';
import { Location } from '../../locations/entities/location.entity';
import { Site } from '../../sites/entities/site.entity';
import { Zone } from '../../zones/entities/zone.entity';
import { InventoryCampaign } from './inventory-campaign.entity';

@Entity('campagnes_perimetres')
@Index('uq_campagnes_perimetres_perimetre', { synchronize: false })
@Check(
  'chk_campagnes_perimetres_hierarchie',
  '"zone_id" IS NULL OR "localisation_id" IS NOT NULL',
)
export class CampaignScope extends TrackedEntity {
  @Column({ name: 'campagne_id', type: 'uuid' })
  campagneId!: string;

  @ManyToOne(() => InventoryCampaign, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'campagne_id' })
  campagne?: InventoryCampaign;

  @Index()
  @Column({ name: 'site_id', type: 'uuid' })
  siteId!: string;

  @ManyToOne(() => Site, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'site_id' })
  site?: Site;

  @Index()
  @Column({ name: 'localisation_id', type: 'uuid', nullable: true })
  localisationId!: string | null;

  @ManyToOne(() => Location, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'localisation_id' })
  localisation?: Location | null;

  @Index()
  @Column({ name: 'zone_id', type: 'uuid', nullable: true })
  zoneId!: string | null;

  @ManyToOne(() => Zone, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'zone_id' })
  zone?: Zone | null;
}
