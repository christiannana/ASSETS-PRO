import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import { IsReferenceCode } from '../../../common/referentials/codes';
import { Trim } from '../../../common/validation/transformers';

export class ZonesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  localisationId?: string;

  @IsOptional()
  @IsUUID()
  siteId?: string;
}

export class CreateZoneDto {
  @IsReferenceCode()
  code!: string;

  @Trim()
  @IsString()
  @MaxLength(150)
  nom!: string;

  @IsUUID()
  localisationId!: string;
}

export class UpdateZoneDto {
  @IsOptional()
  @IsReferenceCode()
  code?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(150)
  nom?: string;

  @IsOptional()
  @IsUUID()
  localisationId?: string;
}
