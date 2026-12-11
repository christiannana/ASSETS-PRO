import {
  BadRequestException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, EntityManager, In, Repository } from 'typeorm';
import { toLoggableError } from '../../common/errors/loggable-error';
import { MailService } from '../../common/mail/mail.service';
import { AppConfiguration } from '../../config/configuration';
import { SETTING_KEYS } from '../settings/setting-keys';
import { SettingsService } from '../settings/settings.service';
import { Site } from '../sites/entities/site.entity';
import { User } from '../users/entities/user.entity';
import {
  AUTH_ERROR_CODES,
  AUTH_MESSAGES,
  DEFAULT_LOCK_DURATION_MINUTES,
  MAX_FAILED_LOGIN_ATTEMPTS,
} from './auth.constants';
import { AuthorizationService } from './authorization/authorization.service';
import { resolveSiteScope } from './authorization/site-scope.service';
import { ChangePasswordDto, LoginDto, ResetPasswordDto } from './dto/auth.dto';
import { PasswordResetToken } from './entities/password-reset-token.entity';
import { AuthenticatedUser } from './interfaces/authenticated-user';
import { buildPasswordResetMail } from './mail/password-reset.mail';
import {
  isLocked,
  registerFailedAttempt,
  resetAttempts,
} from './password/lockout.policy';
import { PasswordHasherService } from './password/password-hasher.service';
import {
  IssuedSession,
  RequestMetadata,
  SessionService,
} from './tokens/session.service';
import { generateOpaqueToken, hashToken } from './tokens/token-hash';
import { TokenService } from './tokens/token.service';

export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  /** Access token lifetime (seconds). */
  expiresIn: number;
  /** Refresh token lifetime (seconds). */
  refreshExpiresIn: number;
  doitChangerMdp: boolean;
}

export interface MeResponse {
  id: string;
  matricule: string | null;
  nom: string;
  prenom: string;
  email: string;
  telephone: string | null;
  serviceId: string | null;
  actif: boolean;
  doitChangerMdp: boolean;
  derniereConnexion: Date | null;
  roles: { id: string; code: string; libelle: string }[];
  permissions: string[];
  sitesAccessibles: {
    tous: boolean;
    sites: { id: string; code: string; nom: string }[];
  };
}

function invalidCredentials(): UnauthorizedException {
  return new UnauthorizedException({
    message: AUTH_MESSAGES.INVALID_CREDENTIALS,
    details: { code: AUTH_ERROR_CODES.IDENTIFIANTS_INVALIDES },
  });
}

function invalidSession(): UnauthorizedException {
  return new UnauthorizedException({
    message: AUTH_MESSAGES.INVALID_SESSION,
    details: { code: AUTH_ERROR_CODES.SESSION_INVALIDE },
  });
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Site) private readonly sites: Repository<Site>,
    private readonly hasher: PasswordHasherService,
    private readonly tokens: TokenService,
    private readonly sessions: SessionService,
    private readonly authorization: AuthorizationService,
    private readonly settings: SettingsService,
    private readonly mail: MailService,
    private readonly config: ConfigService<AppConfiguration, true>,
  ) {}

  /**
   * Same response and comparable duration whatever the reason of the failure (unknown
   * e-mail, wrong password, locked or deactivated account).
   */
  async login(
    dto: LoginDto,
    metadata: RequestMetadata,
  ): Promise<AuthTokensResponse> {
    const identifiant = (dto.identifiant ?? dto.email ?? '').trim();
    const user = identifiant
      ? await this.findForLogin(identifiant)
      : null;
    const now = new Date();
    if (!user || isLocked(user, now)) {
      await this.hasher.verifyAgainstDummy(dto.motDePasse);
      throw invalidCredentials();
    }
    const valid = await this.hasher.verify(user.motDePasseHash, dto.motDePasse);
    if (!valid) {
      await this.registerFailedLogin(user.id, now);
      throw invalidCredentials();
    }
    if (!user.actif) {
      throw invalidCredentials();
    }

    const rehash = this.hasher.needsRehash(user.motDePasseHash)
      ? { motDePasseHash: await this.hasher.hash(dto.motDePasse) }
      : {};
    await this.users.update(
      { id: user.id },
      { ...resetAttempts(), derniereConnexion: now, ...rehash },
    );
    const session = await this.sessions.create(user.id, metadata);
    return this.buildTokens(user.id, session, user.doitChangerMdp);
  }

  async refresh(
    refreshToken: string,
    metadata: RequestMetadata,
  ): Promise<AuthTokensResponse> {
    let doitChangerMdp = false;
    const result = await this.sessions.rotate(
      refreshToken,
      metadata,
      async (userId: string, manager: EntityManager) => {
        const owner = await manager.findOne(User, {
          where: { id: userId },
          select: { id: true, actif: true, doitChangerMdp: true },
        });
        doitChangerMdp = owner?.doitChangerMdp ?? false;
        return owner?.actif === true;
      },
    );
    if (result.status === 'reused') {
      this.logger.warn({
        msg: 'Réutilisation d’un refresh token révoqué : toutes les sessions de l’utilisateur sont révoquées',
        userId: result.userId,
      });
    }
    if (result.status !== 'rotated') {
      throw invalidSession();
    }
    return this.buildTokens(result.userId, result.session, doitChangerMdp);
  }

  async logout(refreshToken: string): Promise<void> {
    if (!(await this.sessions.revokeToken(refreshToken))) {
      throw invalidSession();
    }
  }

  async me(current: AuthenticatedUser): Promise<MeResponse> {
    const user = await this.users.findOne({ where: { id: current.userId } });
    if (!user) {
      throw invalidSession();
    }
    const sites =
      current.siteIds.length > 0
        ? await this.sites.find({
            where: { id: In([...current.siteIds]) },
            select: { id: true, code: true, nom: true },
            order: { code: 'ASC' },
          })
        : [];
    return {
      id: user.id,
      matricule: user.matricule,
      nom: user.nom,
      prenom: user.prenom,
      email: user.email,
      telephone: user.telephone,
      serviceId: user.serviceId,
      actif: user.actif,
      doitChangerMdp: user.doitChangerMdp,
      derniereConnexion: user.derniereConnexion,
      roles: current.roles.map(({ id, code, libelle }) => ({
        id,
        code,
        libelle,
      })),
      permissions: [...current.permissions].sort(),
      sitesAccessibles: {
        tous: resolveSiteScope(current.isAdmin, current.siteIds).tous,
        sites: sites.map(({ id, code, nom }) => ({ id, code, nom })),
      },
    };
  }

  /** Changes the password and closes every other session of the user. */
  async changePassword(
    current: AuthenticatedUser,
    dto: ChangePasswordDto,
  ): Promise<void> {
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.motDePasseHash')
      .where('user.id = :id', { id: current.userId })
      .getOne();
    if (!user) {
      throw invalidSession();
    }
    if (
      !(await this.hasher.verify(user.motDePasseHash, dto.ancienMotDePasse))
    ) {
      throw new BadRequestException(AUTH_MESSAGES.WRONG_CURRENT_PASSWORD);
    }
    if (dto.nouveauMotDePasse === dto.ancienMotDePasse) {
      throw new BadRequestException(AUTH_MESSAGES.SAME_PASSWORD);
    }
    const motDePasseHash = await this.hasher.hash(dto.nouveauMotDePasse);
    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        User,
        { id: user.id },
        { motDePasseHash, doitChangerMdp: false, updatedBy: user.id },
      );
      await this.sessions.revokeAllForUser(user.id, manager, current.sessionId);
    });
    this.authorization.invalidateUser(user.id);
  }

  /**
   * Answers immediately with the same message whether or not the account exists; the
   * lookup, token creation and e-mail are processed in the background.
   */
  requestPasswordReset(email: string, metadata: RequestMetadata): void {
    void this.processPasswordResetRequest(email, metadata).catch(
      (error: unknown) => {
        this.logger.error({
          msg: 'Échec du traitement d’une demande de réinitialisation de mot de passe',
          err: toLoggableError(error),
        });
      },
    );
  }

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const tokenHash = hashToken(dto.token);
    const motDePasseHash = await this.hasher.hash(dto.nouveauMotDePasse);
    const userId = await this.dataSource.transaction(async (manager) => {
      const resetToken = await manager.findOne(PasswordResetToken, {
        where: { tokenHash },
        lock: { mode: 'pessimistic_write' },
      });
      const now = new Date();
      if (
        !resetToken ||
        resetToken.utiliseLe !== null ||
        resetToken.expiresAt.getTime() <= resetToken.createdAt.getTime() ||
        resetToken.expiresAt.getTime() <= now.getTime()
      ) {
        return null;
      }
      const user = await manager.findOne(User, {
        where: { id: resetToken.userId },
        select: { id: true, actif: true },
      });
      if (!user || !user.actif) {
        return null;
      }
      await manager.update(
        PasswordResetToken,
        { id: resetToken.id },
        { utiliseLe: now },
      );
      await this.expirePendingResetTokens(user.id, manager);
      await manager.update(
        User,
        { id: user.id },
        {
          motDePasseHash,
          doitChangerMdp: false,
          ...resetAttempts(),
          updatedBy: user.id,
        },
      );
      await this.sessions.revokeAllForUser(user.id, manager);
      return user.id;
    });
    if (!userId) {
      throw new BadRequestException(AUTH_MESSAGES.INVALID_RESET_TOKEN);
    }
    this.authorization.invalidateUser(userId);
  }

  private async processPasswordResetRequest(
    email: string,
    metadata: RequestMetadata,
  ): Promise<void> {
    const user = await this.users
      .createQueryBuilder('user')
      .where('lower(user.email) = :email', { email })
      .getOne();
    if (!user || !user.actif) {
      return;
    }
    const token = generateOpaqueToken();
    const ttlMinutes = this.config.get('jwt.passwordResetTtlMinutes', {
      infer: true,
    });
    await this.dataSource.transaction(async (manager) => {
      await this.expirePendingResetTokens(user.id, manager);
      await manager.insert(PasswordResetToken, {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + ttlMinutes * 60_000),
        ip: metadata.ip,
        userAgent: metadata.userAgent,
      });
    });
    await this.mail.send(
      buildPasswordResetMail(
        user,
        token,
        ttlMinutes,
        this.config.get('mail.resetPasswordUrl', { infer: true }),
      ),
    );
  }

  /**
   * A new request (or a successful reset) invalidates the user's pending links. They are
   * marked with `expires_at = created_at`, which no valid token can carry, so the
   * invalidation does not depend on the clock.
   */
  private async expirePendingResetTokens(
    userId: string,
    manager: EntityManager,
  ): Promise<void> {
    await manager
      .createQueryBuilder()
      .update(PasswordResetToken)
      .set({ expiresAt: () => 'created_at' })
      .where(
        'user_id = :userId AND utilise_le IS NULL AND expires_at > created_at',
        { userId },
      )
      .execute();
  }

  private async registerFailedLogin(userId: string, now: Date): Promise<void> {
    const lockDurationMinutes = await this.settings.getPositiveNumber(
      SETTING_KEYS.DUREE_VERROUILLAGE_CONNEXION_MIN,
      DEFAULT_LOCK_DURATION_MINUTES,
    );
    await this.dataSource.transaction(async (manager) => {
      const user = await manager.findOne(User, {
        where: { id: userId },
        select: { id: true, tentativesEchec: true, verrouilleJusquA: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!user || isLocked(user, now)) {
        return;
      }
      const next = registerFailedAttempt(user, now, {
        maxAttempts: MAX_FAILED_LOGIN_ATTEMPTS,
        lockDurationMinutes,
      });
      await manager.update(User, { id: userId }, next);
      if (next.verrouilleJusquA) {
        this.logger.warn({
          msg: 'Compte temporairement verrouillé après des échecs de connexion consécutifs',
          userId,
          verrouilleJusquA: next.verrouilleJusquA.toISOString(),
        });
      }
    });
  }

  /** Matches an e-mail or a matricule. The password hash is selected explicitly. */
  private findForLogin(identifiant: string): Promise<User | null> {
    const value = identifiant.trim().toLowerCase();
    return this.users
      .createQueryBuilder('user')
      .addSelect('user.motDePasseHash')
      .where(
        new Brackets((where) => {
          where
            .where('lower(user.email) = :identifiant', { identifiant: value })
            .orWhere('lower(user.matricule) = :identifiant', {
              identifiant: value,
            });
        }),
      )
      .getOne();
  }

  private async buildTokens(
    userId: string,
    session: IssuedSession,
    doitChangerMdp: boolean,
  ): Promise<AuthTokensResponse> {
    return {
      accessToken: await this.tokens.signAccessToken(userId, session.sessionId),
      refreshToken: session.refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.tokens.accessTtlSeconds,
      refreshExpiresIn: this.tokens.refreshTtlSeconds,
      doitChangerMdp,
    };
  }
}
