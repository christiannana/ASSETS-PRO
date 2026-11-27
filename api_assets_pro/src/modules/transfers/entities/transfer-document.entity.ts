import { Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Document } from '../../documents/entities/document.entity';
import { Transfer } from './transfer.entity';

@Entity('transferts_documents')
export class TransferDocument {
  @PrimaryColumn({ name: 'transfert_id', type: 'uuid' })
  transfertId!: string;

  @Index()
  @PrimaryColumn({ name: 'document_id', type: 'uuid' })
  documentId!: string;

  @ManyToOne(() => Transfer, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'transfert_id' })
  transfert?: Transfer;

  @ManyToOne(() => Document, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'document_id' })
  document?: Document;
}
