import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import { Trim, TrimToNull } from '../../../common/validation/transformers';
import { TransferStatus, TransferType } from '../enums/transfer.enums';

export const MAX_TRANSFER_LINES = 500;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function toList(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value;
  }
  if (typeof value === 'string') {
    return value.split(',').filter((item) => item.length > 0);
  }
  return value;
}

export class TransferLineInputDto {
  @IsUUID()
  bienId!: string;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(1000)
  observation?: string | null;
}

export class CreateTransferDto {
  @IsEnum(TransferType)
  type!: TransferType;

  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  motif!: string;

  @IsOptional()
  @IsUUID()
  emplacementDestinationId?: string | null;

  @IsOptional()
  @IsUUID()
  serviceDestinationId?: string | null;

  @IsOptional()
  @IsUUID()
  responsableDestinationId?: string | null;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_TRANSFER_LINES)
  @ValidateNested({ each: true })
  @Type(() => TransferLineInputDto)
  lignes!: TransferLineInputDto[];
}

export class UpdateTransferDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @IsEnum(TransferType)
  type?: TransferType;

  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  motif?: string;

  @IsOptional()
  @IsUUID()
  emplacementDestinationId?: string | null;

  @IsOptional()
  @IsUUID()
  serviceDestinationId?: string | null;

  @IsOptional()
  @IsUUID()
  responsableDestinationId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_TRANSFER_LINES)
  @ValidateNested({ each: true })
  @Type(() => TransferLineInputDto)
  lignes?: TransferLineInputDto[];
}

/** Body of `soumettre` and `executer`. */
export class TransferActionDto {
  @IsInt()
  @Min(1)
  version!: number;
}

export class ValidateTransferDto extends TransferActionDto {
  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(2000)
  commentaire?: string | null;
}

export class RejectTransferDto extends TransferActionDto {
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  motif!: string;
}

export class CancelTransferDto extends TransferActionDto {
  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(2000)
  motif?: string | null;
}

export class TransfersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Transform(({ value }) => toList(value))
  @IsEnum(TransferStatus, { each: true })
  statut?: TransferStatus[];

  @IsOptional()
  @IsEnum(TransferType)
  type?: TransferType;

  @IsOptional()
  @IsUUID()
  serviceId?: string;

  @IsOptional()
  @IsUUID()
  serviceSourceId?: string;

  @IsOptional()
  @IsUUID()
  serviceDestinationId?: string;

  @IsOptional()
  @IsUUID()
  siteId?: string;

  @IsOptional()
  @IsUUID()
  demandeurId?: string;

  @IsOptional()
  @IsUUID()
  bienId?: string;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE, {
    message: 'La date « du » doit être au format AAAA-MM-JJ.',
  })
  du?: string;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE, {
    message: 'La date « au » doit être au format AAAA-MM-JJ.',
  })
  au?: string;
}
