import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import { IsReferenceCode } from '../../../common/referentials/codes';
import { NormalizePhone } from '../../../common/referentials/phones';
import {
  NormalizeEmail,
  ToBoolean,
  Trim,
  TrimToNull,
} from '../../../common/validation/transformers';

export class SuppliersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  actif?: boolean;
}

export class CreateSupplierDto {
  @IsReferenceCode()
  code!: string;

  @Trim()
  @IsString()
  @MaxLength(200)
  raisonSociale!: string;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(150)
  contactNom?: string | null;

  @IsOptional()
  @NormalizePhone()
  @TrimToNull()
  @IsString()
  @MaxLength(30)
  telephone?: string | null;

  @IsOptional()
  @NormalizeEmail()
  @TrimToNull()
  @IsEmail({}, { message: "L'adresse e-mail du fournisseur est invalide." })
  @MaxLength(150)
  email?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(255)
  adresse?: string | null;

  @IsOptional()
  @IsBoolean()
  actif?: boolean;
}

export class UpdateSupplierDto {
  @IsOptional()
  @IsReferenceCode()
  code?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(200)
  raisonSociale?: string;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(150)
  contactNom?: string | null;

  @IsOptional()
  @NormalizePhone()
  @TrimToNull()
  @IsString()
  @MaxLength(30)
  telephone?: string | null;

  @IsOptional()
  @NormalizeEmail()
  @TrimToNull()
  @IsEmail({}, { message: "L'adresse e-mail du fournisseur est invalide." })
  @MaxLength(150)
  email?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(255)
  adresse?: string | null;

  @IsOptional()
  @IsBoolean()
  actif?: boolean;
}
