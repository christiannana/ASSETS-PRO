import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import {
  NormalizeEmail,
  ToBoolean,
  Trim,
  TrimToNull,
} from '../../../common/validation/transformers';
import { MatchesPasswordPolicy } from '../../auth/password/password-policy';

const MAX_ROLES = 50;
const MAX_SITES = 500;

const isPresent = (_object: object, value: unknown): boolean =>
  value !== undefined;

export class CreateUserDto {
  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(30)
  matricule?: string | null;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nom!: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  prenom!: string;

  @NormalizeEmail()
  @IsEmail()
  @MaxLength(150)
  email!: string;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(30)
  telephone?: string | null;

  @IsOptional()
  @IsUUID()
  serviceId?: string | null;

  /** Initial password chosen by the administrator; a change is required at first login. */
  @IsString()
  @MatchesPasswordPolicy()
  motDePasse!: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_ROLES)
  @IsUUID('all', { each: true })
  roleIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_SITES)
  @IsUUID('all', { each: true })
  siteIds?: string[];
}

export class UpdateUserDto {
  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(30)
  matricule?: string | null;

  @ValidateIf(isPresent)
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nom?: string;

  @ValidateIf(isPresent)
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  prenom?: string;

  @ValidateIf(isPresent)
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(150)
  email?: string;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(30)
  telephone?: string | null;

  @IsOptional()
  @IsUUID()
  serviceId?: string | null;
}

export class UsersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  serviceId?: string;

  @IsOptional()
  @IsUUID()
  roleId?: string;

  @IsOptional()
  @IsUUID()
  siteId?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  actif?: boolean;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  inclureSupprimes?: boolean;
}

export class ReplaceUserRolesDto {
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_ROLES)
  @IsUUID('all', { each: true })
  roleIds!: string[];
}

export class ReplaceUserSitesDto {
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_SITES)
  @IsUUID('all', { each: true })
  siteIds!: string[];
}
