import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { AUTH_MESSAGES } from './auth.constants';
import { AuthService, AuthTokensResponse, MeResponse } from './auth.service';
import {
  AllowPendingPasswordChange,
  CurrentUser,
  Public,
  StrictThrottle,
} from './decorators/auth.decorators';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  ResetPasswordDto,
} from './dto/auth.dto';
import type { AuthenticatedUser } from './interfaces/authenticated-user';
import { RequestMetadata } from './tokens/session.service';

const IP_MAX_LENGTH = 45;
const USER_AGENT_MAX_LENGTH = 500;

function requestMetadata(request: Request): RequestMetadata {
  return {
    ip: request.ip ? request.ip.slice(0, IP_MAX_LENGTH) : null,
    userAgent:
      request.get('user-agent')?.slice(0, USER_AGENT_MAX_LENGTH) ?? null,
  };
}

interface MessageResponse {
  message: string;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @StrictThrottle()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(
    @Body() dto: LoginDto,
    @Req() request: Request,
  ): Promise<AuthTokensResponse> {
    return this.auth.login(dto, requestMetadata(request));
  }

  @Public()
  @StrictThrottle()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(
    @Body() dto: RefreshTokenDto,
    @Req() request: Request,
  ): Promise<AuthTokensResponse> {
    return this.auth.refresh(dto.refreshToken, requestMetadata(request));
  }

  /** Authenticated by possession of the refresh token itself (works with an expired access token). */
  @Public()
  @StrictThrottle()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Body() dto: RefreshTokenDto): Promise<void> {
    return this.auth.logout(dto.refreshToken);
  }

  @AllowPendingPasswordChange()
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser): Promise<MeResponse> {
    return this.auth.me(user);
  }

  @AllowPendingPasswordChange()
  @StrictThrottle()
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
  ): Promise<MessageResponse> {
    await this.auth.changePassword(user, dto);
    return { message: AUTH_MESSAGES.PASSWORD_CHANGED };
  }

  @Public()
  @StrictThrottle()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Req() request: Request,
  ): MessageResponse {
    this.auth.requestPasswordReset(dto.email, requestMetadata(request));
    return { message: AUTH_MESSAGES.FORGOT_PASSWORD_ACCEPTED };
  }

  @Public()
  @StrictThrottle()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<MessageResponse> {
    await this.auth.resetPassword(dto);
    return { message: AUTH_MESSAGES.PASSWORD_RESET_DONE };
  }
}
