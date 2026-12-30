import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { LessThan, MoreThan, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { createHash, randomInt, randomUUID } from 'crypto';
import { UsersService } from '../users/users.service';
import { MailService } from '../mail/mail.service';
import { RefreshToken } from './entities/refresh-token.entity';
import { PasswordResetCode } from './entities/password-reset-code.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { Role } from '../../common/enums/role.enum';

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

const BCRYPT_ROUNDS = 10;
const MAX_RESET_ATTEMPTS = 5;

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
    @InjectRepository(RefreshToken)
    private readonly refreshTokensRepository: Repository<RefreshToken>,
    @InjectRepository(PasswordResetCode)
    private readonly resetCodesRepository: Repository<PasswordResetCode>,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.usersService.findByEmail(dto.email);
    if (existing) throw new ConflictException('Ya existe una cuenta con este correo.');

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const user = await this.usersService.create(dto.email, passwordHash, Role.USER);
    return this.issueTokens(user.id, user.email, user.role);
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmail(dto.email);
    if (!user || !user.isEnabled) throw new UnauthorizedException('Credenciales inválidas.');

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) throw new UnauthorizedException('Credenciales inválidas.');

    return this.issueTokens(user.id, user.email, user.role);
  }

  async logout(userId: string, refreshToken: string): Promise<void> {
    await this.refreshTokensRepository.update(
      { userId, tokenHash: this.hashToken(refreshToken), revoked: false },
      { revoked: true },
    );
  }

  /**
   * Renueva la sesión de forma transparente: rota el refresh token
   * (revoca el usado y emite un par nuevo) sin que el usuario deba
   * volver a loguearse mientras el refresh token siga vigente.
   */
  async refresh(userId: string, presentedRefreshToken: string): Promise<TokenPair> {
    const user = await this.usersService.findById(userId);
    if (!user || !user.isEnabled) throw new UnauthorizedException();

    // Buscar y revocar en una sola operación: dos peticiones simultáneas
    // con el mismo token no pueden usarlo las dos.
    const { affected } = await this.refreshTokensRepository.update(
      {
        userId,
        tokenHash: this.hashToken(presentedRefreshToken),
        revoked: false,
        expiresAt: MoreThan(new Date()),
      },
      { revoked: true },
    );
    if (!affected) throw new UnauthorizedException('Refresh token inválido o expirado.');

    return this.issueTokens(user.id, user.email, user.role);
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<void> {
    const user = await this.usersService.findByEmail(dto.email);
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    // El hash se calcula exista o no la cuenta, para que ambos casos tarden parecido.
    const codeHash = await bcrypt.hash(code, BCRYPT_ROUNDS);
    // No revelamos si el correo existe o no.
    if (!user) return;

    const ttlMinutes = Number(process.env.PASSWORD_RESET_CODE_TTL_MINUTES ?? 10);
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

    // Solo el último código pedido sirve.
    await this.resetCodesRepository.update({ userId: user.id, used: false }, { used: true });

    const resetCode = this.resetCodesRepository.create({
      userId: user.id,
      code: codeHash,
      expiresAt,
      used: false,
    });
    await this.resetCodesRepository.save(resetCode);
    // Sin await: ni la demora ni un fallo del correo cambian la respuesta.
    void this.sendResetCode(user.email, code);
  }

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('Las contraseñas no coinciden.');
    }

    const user = await this.usersService.findByEmail(dto.email);
    if (!user) throw new BadRequestException('Código inválido o expirado.');

    await this.consumeResetCode(user.id, dto.code);

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    await this.usersService.updatePassword(user.id, passwordHash);

    // Si un token quedó comprometido, cambiar la contraseña debe cerrar
    // todas las sesiones activas — no solo la que hizo el reset.
    await this.refreshTokensRepository.update({ userId: user.id, revoked: false }, { revoked: true });
  }

  private async sendResetCode(email: string, code: string): Promise<void> {
    try {
      await this.mailService.sendPasswordResetCode(email, code);
    } catch {
      // MailService ya deja el fallo en los logs.
    }
  }

  /**
   * Valida y gasta el código de recuperación. El intento se cuenta ANTES de
   * comparar y en una sola operación, para que las peticiones en paralelo
   * no puedan saltarse el límite. Todos los fallos responden igual.
   */
  private async consumeResetCode(userId: string, code: string): Promise<void> {
    const invalid = new BadRequestException('Código inválido o expirado.');

    const resetCode = await this.resetCodesRepository.findOne({
      where: { userId, used: false },
      order: { createdAt: 'DESC' },
    });
    if (!resetCode || resetCode.expiresAt.getTime() < Date.now()) throw invalid;

    const attempt = await this.resetCodesRepository.increment(
      { id: resetCode.id, used: false, attempts: LessThan(MAX_RESET_ATTEMPTS) },
      'attempts',
      1,
    );
    if (!attempt.affected) throw invalid;
    if (!(await bcrypt.compare(code, resetCode.code))) throw invalid;

    const consumed = await this.resetCodesRepository.update({ id: resetCode.id, used: false }, { used: true });
    if (!consumed.affected) throw invalid;
  }

  private async issueTokens(userId: string, email: string, role: Role): Promise<TokenPair> {
    const payload = { sub: userId, email, role };

    const accessToken = this.jwtService.sign(payload, {
      secret: process.env.JWT_ACCESS_SECRET,
      expiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
    });
    // jti hace único cada token, aunque se emitan dos en el mismo segundo.
    const refreshToken = this.jwtService.sign({ ...payload, jti: randomUUID() }, {
      secret: process.env.JWT_REFRESH_SECRET,
      expiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '30d',
    });

    const tokenHash = this.hashToken(refreshToken);
    const expiresAt = new Date(Date.now() + this.parseExpiryMs(process.env.JWT_REFRESH_EXPIRES_IN ?? '30d'));
    await this.refreshTokensRepository.save(
      this.refreshTokensRepository.create({ userId, tokenHash, expiresAt, revoked: false }),
    );

    return { accessToken, refreshToken };
  }

  /**
   * SHA-256 y no bcrypt: bcrypt ignora todo lo que pasa de 72 bytes, y un
   * JWT del mismo usuario empieza siempre igual. El token ya es aleatorio
   * y firmado, así que no necesita un hash lento.
   */
  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private parseExpiryMs(value: string): number {
    const match = /^(\d+)([smhd])$/.exec(value);
    if (!match) return 30 * 24 * 60 * 60 * 1000;
    const amount = Number(match[1]);
    const unit = match[2];
    const unitMs = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[unit] ?? 86_400_000;
    return amount * unitMs;
  }
}
