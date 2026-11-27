import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MailModule } from '../../common/mail/mail.module';
import { SettingsModule } from '../settings/settings.module';
import { Site } from '../sites/entities/site.entity';
import { User } from '../users/entities/user.entity';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthorizationService } from './authorization/authorization.service';
import { SiteScopeService } from './authorization/site-scope.service';
import { PasswordResetToken } from './entities/password-reset-token.entity';
import { RefreshToken } from './entities/refresh-token.entity';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { PermissionsGuard } from './guards/permissions.guard';
import { PasswordHasherService } from './password/password-hasher.service';
import { SessionService } from './tokens/session.service';
import { TokenService } from './tokens/token.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([RefreshToken, PasswordResetToken, User, Site]),
    // Secrets and lifetimes are passed on each sign / verify call (distinct access / refresh secrets).
    JwtModule.register({}),
    SettingsModule,
    MailModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthorizationService,
    SiteScopeService,
    PasswordHasherService,
    TokenService,
    SessionService,
    JwtAuthGuard,
    PermissionsGuard,
  ],
  exports: [
    TypeOrmModule,
    AuthorizationService,
    SiteScopeService,
    PasswordHasherService,
    TokenService,
    SessionService,
    JwtAuthGuard,
    PermissionsGuard,
  ],
})
export class AuthModule {}
