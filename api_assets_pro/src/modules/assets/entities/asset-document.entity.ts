import {
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { Document } from '../../documents/entities/document.entity';
import { Asset } from './asset.entity';

@Entity('biens_documents')
export class AssetDocument {
  @PrimaryColumn({ name: 'bien_id', type: 'uuid' })
  bienId!: string;

  @Index()
  @PrimaryColumn({ name: 'document_id', type: 'uuid' })
  documentId!: string;

  @ManyToOne(() => Asset, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'bien_id' })
  bien?: Asset;

  @ManyToOne(() => Document, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'document_id' })
  document?: Document;

  @CreateDateColumn({ name: 'date_lien', type: 'timestamptz' })
  dateLien!: Date;
}
