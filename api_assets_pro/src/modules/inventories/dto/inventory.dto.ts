import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import { Trim, TrimToNull } from '../../../common/validation/transformers';
import { AssetCondition } from '../../assets/enums/asset.enums';

export const MAX_INVENTORY_BATCH = 200;

/** One observation. `codeBarre` is the value scanned; `bienId` addresses a known asset. */
export class CreateInventoryDto {
  @IsOptional()
  @IsUUID()
  bienId?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  codeBarre?: string;

  @IsEnum(AssetCondition, { message: "L'état constaté est invalide." })
  etatConstate!: AssetCondition;

  @IsUUID()
  emplacementConstateId!: string;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(2000)
  commentaire?: string | null;
}

export class UpdateInventoryDto {
  @IsEnum(AssetCondition, { message: "L'état constaté est invalide." })
  etatConstate!: AssetCondition;

  @IsUUID()
  emplacementConstateId!: string;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(2000)
  commentaire?: string | null;
}

export class InventoryBatchDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_INVENTORY_BATCH)
  @ValidateNested({ each: true })
  @Type(() => CreateInventoryDto)
  scans!: CreateInventoryDto[];
}

export class InventoriesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  bienId?: string;

  @IsOptional()
  @IsUUID()
  utilisateurId?: string;

  @IsOptional()
  @IsUUID()
  siteId?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'La date doit être au format AAAA-MM-JJ.',
  })
  du?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'La date doit être au format AAAA-MM-JJ.',
  })
  au?: string;
}
