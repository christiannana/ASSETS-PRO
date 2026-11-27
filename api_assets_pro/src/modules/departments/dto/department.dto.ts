import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import { IsReferenceCode } from '../../../common/referentials/codes';
import { ToBoolean, Trim } from '../../../common/validation/transformers';

export class DepartmentsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  siteId?: string;

  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  actif?: boolean;
}

export class CreateDepartmentDto {
  @IsReferenceCode()
  code!: string;

  @Trim()
  @IsString()
  @MaxLength(150)
  nom!: string;

  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @IsOptional()
  @IsUUID()
  responsableId?: string | null;

  @IsOptional()
  @IsUUID()
  siteId?: string | null;

  @IsOptional()
  @IsBoolean()
  actif?: boolean;
}

export class UpdateDepartmentDto {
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
  parentId?: string | null;

  @IsOptional()
  @IsUUID()
  responsableId?: string | null;

  @IsOptional()
  @IsUUID()
  siteId?: string | null;

  @IsOptional()
  @IsBoolean()
  actif?: boolean;
}

export class CostCenterLinkDto {
  @IsUUID()
  centreCoutId!: string;

  @IsBoolean()
  principal!: boolean;
}

export class ReplaceDepartmentCostCentersDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CostCenterLinkDto)
  centres!: CostCenterLinkDto[];
}
