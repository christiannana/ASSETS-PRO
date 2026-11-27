import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import {
  ToBoolean,
  Trim,
  TrimToNull,
} from '../../../common/validation/transformers';

export const ROLE_CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,49}$/;
const MAX_PERMISSIONS = 1000;

export class CreateRoleDto {
  @Trim()
  @IsString()
  @Matches(ROLE_CODE_PATTERN, {
    message:
      'Le code du rôle doit contenir de 2 à 50 caractères : majuscules, chiffres et « _ », en commençant par une lettre.',
  })
  code!: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  libelle!: string;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(2000)
  description?: string | null;
}

/** The code is immutable: it is referenced by the permission matrix and the guards. */
export class UpdateRoleDto {
  @ValidateIf((_object: object, value: unknown) => value !== undefined)
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  libelle?: string;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(2000)
  description?: string | null;
}

export class RolesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  inclureSupprimes?: boolean;
}

export class ReplaceRolePermissionsDto {
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_PERMISSIONS)
  @IsUUID('all', { each: true })
  permissionIds!: string[];
}
