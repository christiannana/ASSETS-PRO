import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { enumCheck } from '../../../database/sql.util';
import { TrackedEntity } from '../../../database/base.entity';
import { AssetCondition } from '../../assets/enums/asset.enums';
import { Asset } from '../../assets/entities/asset.entity';
import { Document } from '../../documents/entities/document.entity';
import { Place } from '../../places/entities/place.entity';
import { User } from '../../users/entities/user.entity';

/** A field observation of one asset. Rows are append-only: a later visit adds a row. */
@Entity('inventaires')
@Check(
  'chk_inventaires_etat_constate',
  enumCheck('etat_constate', AssetCondition),
)
export class Inventory extends TrackedEntity {
  @Index()
  @Column({ name: 'bien_id', type: 'uuid' })
  bienId!: string;

  @ManyToOne(() => Asset, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'bien_id' })
  bien?: Asset;

  @Index()
  @Column({ name: 'utilisateur_id', type: 'uuid' })
  utilisateurId!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'utilisateur_id' })
  utilisateur?: User;

  @Column({ name: 'etat_constate', type: 'varchar', length: 20 })
  etatConstate!: AssetCondition;

  @Index()
  @Column({ name: 'emplacement_constate_id', type: 'uuid' })
  emplacementConstateId!: string;

  @ManyToOne(() => Place, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'emplacement_constate_id' })
  emplacementConstate?: Place;

  @Column({ name: 'commentaire', type: 'text', nullable: true })
  commentaire!: string | null;

  /** Firebase download URL of the photo taken for this observation. */
  @Column({ name: 'url_photo', type: 'varchar', length: 2000, nullable: true })
  urlPhoto!: string | null;

  @Index()
  @Column({ name: 'photo_document_id', type: 'uuid', nullable: true })
  photoDocumentId!: string | null;

  @ManyToOne(() => Document, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'photo_document_id' })
  photoDocument?: Document | null;

  @Index()
  @Column({ name: 'constate_le', type: 'timestamptz' })
  constateLe!: Date;
}
