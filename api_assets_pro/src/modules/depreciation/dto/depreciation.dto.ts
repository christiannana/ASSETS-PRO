import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import { ToBoolean } from '../../../common/validation/transformers';

export const MAX_CALCULATION_ASSETS = 10_000;
export const MIN_EXERCICE = 1900;
export const MAX_EXERCICE = 2999;

export class CalculateDepreciationDto {
  @IsInt()
  @Min(MIN_EXERCICE)
  @Max(MAX_EXERCICE)
  exercice!: number;

  @IsOptional()
  @IsUUID()
  siteId?: string;

  @IsOptional()
  @IsUUID()
  categorieId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_CALCULATION_ASSETS)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  bienIds?: string[];

  /** Mandatory: a forgotten flag must never write by accident. */
  @IsBoolean()
  simulation!: boolean;
}

export class DepreciationsQueryDto extends PaginationQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(MIN_EXERCICE)
  @Max(MAX_EXERCICE)
  exercice!: number;

  @IsOptional()
  @IsUUID()
  siteId?: string;

  @IsOptional()
  @IsUUID()
  categorieId?: string;

  @IsOptional()
  @IsUUID()
  centreCoutId?: string;

  @IsOptional()
  @IsUUID()
  bienId?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  verrouille?: boolean;
}
