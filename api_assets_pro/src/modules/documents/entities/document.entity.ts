import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { enumCheck } from '../../../database/sql.util';
import { User } from '../../users/entities/user.entity';
import { DocumentType } from '../enums/document-type.enum';

@Entity('documents')
@Index('uq_documents_nom_stockage', { synchronize: false })
@Check('chk_documents_type_document', enumCheck('type_document', DocumentType))
@Check('chk_documents_taille_octets', '"taille_octets" >= 0')
@Check('chk_documents_hash_sha256', `"hash_sha256" ~ '^[a-f0-9]{64}$'`)
export class Document extends BaseEntity {
  @Column({ name: 'nom_original', type: 'varchar', length: 255 })
  nomOriginal!: string;

  @Column({ name: 'nom_stockage', type: 'varchar', length: 255 })
  nomStockage!: string;

  @Column({ name: 'chemin', type: 'varchar', length: 500 })
  chemin!: string;

  @Column({ name: 'mime_type', type: 'varchar', length: 100 })
  mimeType!: string;

  @Column({ name: 'taille_octets', type: 'integer' })
  tailleOctets!: number;

  @Index()
  @Column({ name: 'hash_sha256', type: 'char', length: 64 })
  hashSha256!: string;

  @Column({
    name: 'type_document',
    type: 'varchar',
    length: 20,
    default: DocumentType.AUTRE,
  })
  typeDocument!: DocumentType;

  @Column({ name: 'description', type: 'text', nullable: true })
  description!: string | null;

  @Index()
  @Column({ name: 'uploaded_by', type: 'uuid' })
  uploadedBy!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'uploaded_by' })
  uploader?: User;
}
