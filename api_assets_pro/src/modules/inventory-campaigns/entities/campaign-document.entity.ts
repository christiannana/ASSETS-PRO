import { Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Document } from '../../documents/entities/document.entity';
import { InventoryCampaign } from './inventory-campaign.entity';

@Entity('campagnes_documents')
export class CampaignDocument {
  @PrimaryColumn({ name: 'campagne_id', type: 'uuid' })
  campagneId!: string;

  @Index()
  @PrimaryColumn({ name: 'document_id', type: 'uuid' })
  documentId!: string;

  @ManyToOne(() => InventoryCampaign, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'campagne_id' })
  campagne?: InventoryCampaign;

  @ManyToOne(() => Document, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'document_id' })
  document?: Document;
}
