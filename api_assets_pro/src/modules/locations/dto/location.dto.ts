import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import { IsReferenceCode } from '../../../common/referentials/codes';
import { Trim } from '../../../common/validation/transformers';
import { LocationType } from '../enums/location-type.enum';

export class LocationsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  siteId?: string;
}

export class CreateLocationDto {
  @IsReferenceCode()
  code!: string;

  @Trim()
  @IsString()
  @MaxLength(150)
  nom!: string;

  @IsOptional()
  @IsEnum(LocationType, { message: 'Le type de localisation est invalide.' })
  type?: LocationType;

  @IsUUID()
  siteId!: string;
}

export class UpdateLocationDto {
  @IsOptional()
  @IsReferenceCode()
  code?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(150)
  nom?: string;

  @IsOptional()
  @IsEnum(LocationType, { message: 'Le type de localisation est invalide.' })
  type?: LocationType;

  @IsOptional()
  @IsUUID()
  siteId?: string;
}
