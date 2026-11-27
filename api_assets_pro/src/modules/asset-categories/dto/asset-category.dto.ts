import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { DepreciationMethod } from '../../../common/enums/depreciation-method.enum';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import {
  IsPrefixCode,
  IsReferenceCode,
} from '../../../common/referentials/codes';
import { ToBoolean, Trim } from '../../../common/validation/transformers';

export class AssetCategoriesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  familleId?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  amortissable?: boolean;
}

export class CreateAssetCategoryDto {
  @IsReferenceCode()
  code!: string;

  @Trim()
  @IsString()
  @MaxLength(150)
  libelle!: string;

  @IsUUID()
  familleId!: string;

  @IsPrefixCode()
  prefixeCode!: string;

  @IsOptional()
  @IsBoolean()
  amortissable?: boolean;

  @IsOptional()
  @IsEnum(DepreciationMethod, {
    message: "Le mode d'amortissement est invalide.",
  })
  modeAmortissementDefaut?: DepreciationMethod;

  @IsOptional()
  @IsInt()
  @Min(1)
  dureeAmortissementDefautMois?: number | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(100)
  tauxDefaut?: number | null;
}

export class UpdateAssetCategoryDto {
  @IsOptional()
  @IsReferenceCode()
  code?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(150)
  libelle?: string;

  @IsOptional()
  @IsUUID()
  familleId?: string;

  @IsOptional()
  @IsPrefixCode()
  prefixeCode?: string;

  @IsOptional()
  @IsBoolean()
  amortissable?: boolean;

  @IsOptional()
  @IsEnum(DepreciationMethod, {
    message: "Le mode d'amortissement est invalide.",
  })
  modeAmortissementDefaut?: DepreciationMethod;

  @IsOptional()
  @IsInt()
  @Min(1)
  dureeAmortissementDefautMois?: number | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(100)
  tauxDefaut?: number | null;
}
