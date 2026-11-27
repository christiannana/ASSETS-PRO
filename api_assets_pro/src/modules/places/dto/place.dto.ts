import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import { IsReferenceCode } from '../../../common/referentials/codes';
import { Trim } from '../../../common/validation/transformers';
import { PlaceType } from '../enums/place-type.enum';

export class PlacesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  zoneId?: string;

  @IsOptional()
  @IsUUID()
  localisationId?: string;

  @IsOptional()
  @IsUUID()
  siteId?: string;

  @IsOptional()
  @IsEnum(PlaceType, { message: "Le type d'emplacement est invalide." })
  type?: PlaceType;
}

export class CreatePlaceDto {
  @IsReferenceCode()
  code!: string;

  @Trim()
  @IsString()
  @MaxLength(150)
  nom!: string;

  @IsOptional()
  @IsEnum(PlaceType, { message: "Le type d'emplacement est invalide." })
  type?: PlaceType;

  @IsUUID()
  zoneId!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  capacite?: number | null;
}

export class UpdatePlaceDto {
  @IsOptional()
  @IsReferenceCode()
  code?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(150)
  nom?: string;

  @IsOptional()
  @IsEnum(PlaceType, { message: "Le type d'emplacement est invalide." })
  type?: PlaceType;

  @IsOptional()
  @IsUUID()
  zoneId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  capacite?: number | null;
}
