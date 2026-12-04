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

export class LoginDto {
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(EMAIL_MAX_LENGTH)
  email!: string;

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
