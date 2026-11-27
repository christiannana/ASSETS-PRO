import { Check, Column, Entity, Index } from 'typeorm';
import { TrackedEntity } from '../base.entity';

/** Gapless counters used to generate business codes (section 7.1), incremented under row lock. */
@Entity('sequences_codes')
@Check('chk_sequences_codes_derniere_valeur', '"derniere_valeur" >= 0')
export class CodeSequence extends TrackedEntity {
  @Index('uq_sequences_codes_cle', { unique: true })
  @Column({ name: 'cle', type: 'varchar', length: 100 })
  cle!: string;

  @Column({ name: 'derniere_valeur', type: 'integer', default: 0 })
  derniereValeur!: number;
}
