import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import { IsSiteCode } from '../../../common/referentials/codes';
import {
  ToBoolean,
  Trim,
  TrimToNull,
} from '../../../common/validation/transformers';

export class SitesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  actif?: boolean;
}

export class CreateSiteDto {
  @IsSiteCode()
  code!: string;

  @Trim()
  @IsString()
  @MaxLength(150)
  nom!: string;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(255)
  adresse?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(100)
  ville?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(100)
  pays?: string | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(-180)
  @Max(180)
  longitude?: number | null;

  @IsOptional()
  @IsBoolean()
  actif?: boolean;
}

export class UpdateSiteDto {
  @IsOptional()
  @IsSiteCode()
  code?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(150)
  nom?: string;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(255)
  adresse?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(100)
  ville?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(100)
  pays?: string | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(-180)
  @Max(180)
  longitude?: number | null;

  @IsOptional()
  @IsBoolean()
  actif?: boolean;
}
