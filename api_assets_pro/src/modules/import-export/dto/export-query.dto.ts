import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { ToBoolean } from '../../../common/validation/transformers';
import {
  MAX_EXERCICE,
  MIN_EXERCICE,
} from '../../depreciation/dto/depreciation.dto';

/** Filters of `GET /import-export/amortissements/exporter` (no pagination: the file is complete). */
export class DepreciationExportQueryDto {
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
  @ToBoolean()
  @IsBoolean()
  verrouille?: boolean;
}
