import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { NormalizeEmail, Trim } from '../../../common/validation/transformers';
import {
  MatchesPasswordPolicy,
  PASSWORD_MAX_LENGTH,
} from '../password/password-policy';

const EMAIL_MAX_LENGTH = 150;
const TOKEN_MAX_LENGTH = 2048;

function hasText(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

export class LoginDto {
  /** Matricule ou adresse e-mail. Utilisé par l’application mobile à la place de `email`. */
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(EMAIL_MAX_LENGTH)
  identifiant?: string;

  @NormalizeEmail()
  @ValidateIf(
    (dto: LoginDto) => dto.email != null || !hasText(dto.identifiant),
  )
  @IsEmail()
  @MaxLength(EMAIL_MAX_LENGTH)
  email?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(PASSWORD_MAX_LENGTH)
  motDePasse!: string;
}

export class RefreshTokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(TOKEN_MAX_LENGTH)
  refreshToken!: string;
}

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(PASSWORD_MAX_LENGTH)
  ancienMotDePasse!: string;

  @IsString()
  @MatchesPasswordPolicy()
  nouveauMotDePasse!: string;
}

export class ForgotPasswordDto {
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(EMAIL_MAX_LENGTH)
  email!: string;
}

export class ResetPasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(TOKEN_MAX_LENGTH)
  token!: string;

  @IsString()
  @MatchesPasswordPolicy()
  nouveauMotDePasse!: string;
}
