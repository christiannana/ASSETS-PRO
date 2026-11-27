import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import { IsReferenceCode } from '../../../common/referentials/codes';
import { Trim, TrimToNull } from '../../../common/validation/transformers';
import { AssetNature } from '../enums/asset-nature.enum';

export class AssetFamiliesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(AssetNature, { message: 'La nature est invalide.' })
  nature?: AssetNature;
}

export class CreateAssetFamilyDto {
  @IsReferenceCode()
  code!: string;

  @Trim()
  @IsString()
  @MaxLength(150)
  libelle!: string;

  @IsOptional()
  @TrimToNull()
  @IsString()
  description?: string | null;

  @IsEnum(AssetNature, { message: 'La nature est invalide.' })
  nature!: AssetNature;
}

export class UpdateAssetFamilyDto {
  @IsOptional()
  @IsReferenceCode()
  code?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(150)
  libelle?: string;

  @IsOptional()
  @TrimToNull()
  @IsString()
  description?: string | null;

  @IsOptional()
  @IsEnum(AssetNature, { message: 'La nature est invalide.' })
  nature?: AssetNature;
}
