import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import { IsReferenceCode } from '../../../common/referentials/codes';
import { ToBoolean, Trim } from '../../../common/validation/transformers';

export class CostCentersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  actif?: boolean;
}

export class CreateCostCenterDto {
  @IsReferenceCode()
  code!: string;

  @Trim()
  @IsString()
  @MaxLength(150)
  libelle!: string;

  @IsOptional()
  @IsBoolean()
  actif?: boolean;
}

export class UpdateCostCenterDto {
  @IsOptional()
  @IsReferenceCode()
  code?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(150)
  libelle?: string;

  @IsOptional()
  @IsBoolean()
  actif?: boolean;
}
