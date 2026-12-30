import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import { AuthService } from '../../../src/modules/auth/auth.service';
import { PasswordResetCode } from '../../../src/modules/auth/entities/password-reset-code.entity';
import { RefreshToken } from '../../../src/modules/auth/entities/refresh-token.entity';
import { MailService } from '../../../src/modules/mail/mail.service';
import { UsersService } from '../../../src/modules/users/users.service';
import { aUser, IDS } from '../../support/builders';
import { mockRepository } from '../../support/mocks';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

describe('AuthService', () => {
  let service: AuthService;
  let users: any;
  let jwt: any;
  let mail: any;
  let tokens: ReturnType<typeof mockRepository>;
  let codes: ReturnType<typeof mockRepository>;

  beforeEach(async () => {
    users = { findByEmail: jest.fn(), findById: jest.fn(), create: jest.fn(), updatePassword: jest.fn() };
    jwt = { sign: jest.fn().mockReturnValueOnce('access').mockReturnValueOnce('refresh') };
    mail = { sendPasswordResetCode: jest.fn() };
    tokens = mockRepository();
    codes = mockRepository();
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: users },
        { provide: JwtService, useValue: jwt },
        { provide: MailService, useValue: mail },
        { provide: getRepositoryToken(RefreshToken), useValue: tokens },
        { provide: getRepositoryToken(PasswordResetCode), useValue: codes },
      ],
    }).compile();
    service = module.get(AuthService);
  });

  describe('register', () => {
    const dto = { email: 'ana@olea.app', password: 'Clave1234' };

    it('crea el usuario con rol user, clave hasheada y devuelve los tokens', async () => {
      // Arrange
      users.findByEmail.mockResolvedValue(null);
      users.create.mockResolvedValue(aUser());
      // Act
      const result = await service.register(dto);
      // Assert
      expect(result).toEqual({ accessToken: 'access', refreshToken: 'refresh' });
      const [email, hash, role] = users.create.mock.calls[0];
      expect([email, role]).toEqual([dto.email, 'user']);
      expect(hash).not.toBe(dto.password);
      expect(await bcrypt.compare(dto.password, hash)).toBe(true);
      expect(tokens.save).toHaveBeenCalledTimes(1);
    });

    it('lanza ConflictException si el correo ya existe', async () => {
      // Arrange
      users.findByEmail.mockResolvedValue(aUser());
      // Act
      const act = service.register(dto);
      // Assert
      await expect(act).rejects.toThrow(ConflictException);
      expect(users.create).not.toHaveBeenCalled();
    });

    it('propaga un fallo de base de datos', async () => {
      // Arrange
      users.findByEmail.mockRejectedValue(new Error('db caída'));
      // Act
      const act = service.register(dto);
      // Assert
      await expect(act).rejects.toThrow('db caída');
    });
  });

  describe('login', () => {
    const dto = { email: 'ana@olea.app', password: 'Clave1234' };

    it('devuelve tokens con credenciales correctas', async () => {
      // Arrange
      users.findByEmail.mockResolvedValue(aUser({ passwordHash: await bcrypt.hash(dto.password, 4) }));
      // Act
      const result = await service.login(dto);
      // Assert
      expect(result).toEqual({ accessToken: 'access', refreshToken: 'refresh' });
    });

    it.each([
      ['el usuario no existe', null],
      ['el usuario está deshabilitado', aUser({ isEnabled: false })],
    ])('lanza UnauthorizedException si %s', async (_caso, user) => {
      // Arrange
      users.findByEmail.mockResolvedValue(user);
      // Act
      const act = service.login(dto);
      // Assert
      await expect(act).rejects.toThrow(UnauthorizedException);
    });

    it('lanza UnauthorizedException si la contraseña no coincide', async () => {
      // Arrange
      users.findByEmail.mockResolvedValue(aUser({ passwordHash: await bcrypt.hash('OtraClave1', 4) }));
      // Act
      const act = service.login(dto);
      // Assert
      await expect(act).rejects.toThrow('Credenciales inválidas.');
      expect(jwt.sign).not.toHaveBeenCalled();
    });
  });

  describe('logout', () => {
    it('revoca solo el token presentado, buscándolo por su hash SHA-256', async () => {
      // Arrange
      const tokenHash = sha256('mi-token');
      // Act
      await service.logout(IDS.owner, 'mi-token');
      // Assert
      expect(tokens.update).toHaveBeenCalledWith({ userId: IDS.owner, tokenHash, revoked: false }, { revoked: true });
    });
  });

  describe('refresh', () => {
    it('revoca el token usado y emite un par nuevo', async () => {
      // Arrange
      users.findById.mockResolvedValue(aUser());
      tokens.update.mockResolvedValue({ affected: 1 });
      // Act
      const result = await service.refresh(IDS.owner, 'viejo');
      // Assert
      expect(tokens.update.mock.calls[0][0]).toMatchObject({ userId: IDS.owner, tokenHash: sha256('viejo'), revoked: false });
      expect(result).toEqual({ accessToken: 'access', refreshToken: 'refresh' });
    });

    it.each([
      ['no existe', null],
      ['está deshabilitado', aUser({ isEnabled: false })],
    ])('rechaza si el usuario %s', async (_caso, user) => {
      // Arrange
      users.findById.mockResolvedValue(user);
      // Act
      const act = service.refresh(IDS.owner, 'viejo');
      // Assert
      await expect(act).rejects.toThrow(UnauthorizedException);
      expect(tokens.update).not.toHaveBeenCalled();
    });

    it('rechaza un token desconocido, revocado o vencido', async () => {
      // Arrange
      users.findById.mockResolvedValue(aUser());
      tokens.update.mockResolvedValue({ affected: 0 });
      // Act
      const act = service.refresh(IDS.owner, 'viejo');
      // Assert
      await expect(act).rejects.toThrow('Refresh token inválido o expirado.');
      expect(jwt.sign).not.toHaveBeenCalled();
    });
  });

  describe('sesiones (BUG-01 corregido)', () => {
    const dto = { email: 'ana@olea.app', password: 'Clave1234' };

    beforeEach(async () => {
      // Repositorio en memoria y tokens que empiezan igual, como los JWT reales.
      const rows: any[] = [];
      tokens.save.mockImplementation(async (row: any) => {
        rows.push(row);
        return row;
      });
      tokens.update.mockImplementation(async (where: any, changes: any) => {
        const found = rows.filter(
          (r) => r.userId === where.userId && r.tokenHash === where.tokenHash && r.revoked === where.revoked,
        );
        found.forEach((r) => Object.assign(r, changes));
        return { affected: found.length };
      });
      jwt.sign = jest.fn((payload: any) => `${'x'.repeat(72)}.${payload.jti ?? 'access'}`);
      users.findByEmail.mockResolvedValue(aUser({ passwordHash: await bcrypt.hash(dto.password, 4) }));
      users.findById.mockResolvedValue(aUser());
    });

    it('un refresh token usado no vuelve a servir', async () => {
      // Arrange
      const first = await service.login(dto);
      await service.refresh(IDS.owner, first.refreshToken);
      // Act
      const act = service.refresh(IDS.owner, first.refreshToken);
      // Assert
      await expect(act).rejects.toThrow(UnauthorizedException);
    });

    it('logout cierra esa sesión y deja viva la otra', async () => {
      // Arrange
      const phone = await service.login(dto);
      const laptop = await service.login(dto);
      // Act
      await service.logout(IDS.owner, phone.refreshToken);
      // Assert
      await expect(service.refresh(IDS.owner, phone.refreshToken)).rejects.toThrow(UnauthorizedException);
      await expect(service.refresh(IDS.owner, laptop.refreshToken)).resolves.toHaveProperty('accessToken');
    });
  });

  describe('forgotPassword', () => {
    it('no revela ni hace nada si el correo no existe', async () => {
      // Arrange
      users.findByEmail.mockResolvedValue(null);
      // Act
      await service.forgotPassword({ email: 'nadie@olea.app' });
      // Assert
      expect(codes.save).not.toHaveBeenCalled();
      expect(mail.sendPasswordResetCode).not.toHaveBeenCalled();
    });

    it('envía un código de 6 dígitos y guarda solo su hash, con vigencia de 10 minutos', async () => {
      // Arrange
      users.findByEmail.mockResolvedValue(aUser());
      const before = Date.now();
      // Act
      await service.forgotPassword({ email: 'ana@olea.app' });
      // Assert
      const saved = codes.save.mock.calls[0][0];
      const [to, sent] = mail.sendPasswordResetCode.mock.calls[0];
      expect(to).toBe('ana@olea.app');
      expect(sent).toMatch(/^\d{6}$/);
      expect(saved.code).not.toBe(sent);
      expect(await bcrypt.compare(sent, saved.code)).toBe(true);
      expect(saved.used).toBe(false);
      expect(saved.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 10 * 60_000);
    });

    it('anula los códigos anteriores del usuario', async () => {
      // Arrange
      users.findByEmail.mockResolvedValue(aUser());
      // Act
      await service.forgotPassword({ email: 'ana@olea.app' });
      // Assert
      expect(codes.update).toHaveBeenCalledWith({ userId: IDS.owner, used: false }, { used: true });
    });

    it('[BUG-06 corregido] responde igual aunque falle el correo', async () => {
      // Arrange
      users.findByEmail.mockResolvedValue(aUser());
      mail.sendPasswordResetCode.mockRejectedValue(new Error('SMTP'));
      // Act
      const act = service.forgotPassword({ email: 'ana@olea.app' });
      // Assert
      await expect(act).resolves.toBeUndefined();
      expect(mail.sendPasswordResetCode).toHaveBeenCalledTimes(1);
    });

    it('no espera a que el servidor de correo responda', async () => {
      // Arrange: un envío que nunca termina
      users.findByEmail.mockResolvedValue(aUser());
      mail.sendPasswordResetCode.mockReturnValue(new Promise(() => undefined));
      // Act
      const act = service.forgotPassword({ email: 'ana@olea.app' });
      // Assert
      await expect(act).resolves.toBeUndefined();
    });

    it('propaga un fallo de base de datos y no envía nada', async () => {
      // Arrange
      users.findByEmail.mockResolvedValue(aUser());
      codes.save.mockRejectedValue(new Error('db caída'));
      // Act
      const act = service.forgotPassword({ email: 'ana@olea.app' });
      // Assert
      await expect(act).rejects.toThrow('db caída');
      expect(mail.sendPasswordResetCode).not.toHaveBeenCalled();
    });
  });

  describe('resetPassword', () => {
    const dto = { email: 'ana@olea.app', code: '123456', newPassword: 'Nueva1234', confirmPassword: 'Nueva1234' };

    const storedCode = async (o: any = {}) => ({
      id: IDS.step,
      code: await bcrypt.hash(dto.code, 4),
      expiresAt: new Date(Date.now() + 60_000),
      ...o,
    });

    beforeEach(() => {
      codes.increment.mockResolvedValue({ affected: 1 });
      codes.update.mockResolvedValue({ affected: 1 });
    });

    it('cambia la contraseña, gasta el código y revoca las sesiones', async () => {
      // Arrange
      users.findByEmail.mockResolvedValue(aUser());
      codes.findOne.mockResolvedValue(await storedCode());
      // Act
      await service.resetPassword(dto);
      // Assert
      expect(codes.update).toHaveBeenCalledWith({ id: IDS.step, used: false }, { used: true });
      expect(await bcrypt.compare(dto.newPassword, users.updatePassword.mock.calls[0][1])).toBe(true);
      expect(tokens.update).toHaveBeenCalledWith({ userId: IDS.owner, revoked: false }, { revoked: true });
    });

    it('un código incorrecto cuenta como intento y no cambia nada', async () => {
      // Arrange
      users.findByEmail.mockResolvedValue(aUser());
      codes.findOne.mockResolvedValue(await storedCode());
      // Act
      const act = service.resetPassword({ ...dto, code: '654321' });
      // Assert
      await expect(act).rejects.toThrow('Código inválido o expirado.');
      expect(codes.increment).toHaveBeenCalledTimes(1);
      expect(codes.update).not.toHaveBeenCalled();
      expect(users.updatePassword).not.toHaveBeenCalled();
    });

    it.each([
      ['ya no quedan intentos', 0, 1],
      ['otra petición gastó el código antes', 1, 0],
    ])('rechaza el código correcto si %s', async (_caso, attempted, consumed) => {
      // Arrange
      users.findByEmail.mockResolvedValue(aUser());
      codes.findOne.mockResolvedValue(await storedCode());
      codes.increment.mockResolvedValue({ affected: attempted });
      codes.update.mockResolvedValue({ affected: consumed });
      // Act
      const act = service.resetPassword(dto);
      // Assert
      await expect(act).rejects.toThrow(BadRequestException);
      expect(users.updatePassword).not.toHaveBeenCalled();
    });

    it.each([
      [4, 'fulfilled'],
      [5, 'rejected'],
    ])('tras %s fallos, el código correcto queda %s', async (failures, expected) => {
      // Arrange: un código en memoria que acumula intentos de verdad
      const row = await storedCode({ used: false, attempts: 0 });
      users.findByEmail.mockResolvedValue(aUser());
      codes.findOne.mockResolvedValue(row);
      codes.increment.mockImplementation(async () => (row.attempts < 5 ? { affected: ++row.attempts && 1 } : { affected: 0 }));
      for (let i = 0; i < failures; i++) await service.resetPassword({ ...dto, code: '654321' }).catch(() => undefined);
      // Act
      const [result] = await Promise.allSettled([service.resetPassword(dto)]);
      // Assert
      expect(result.status).toBe(expected);
    });

    it('rechaza si las contraseñas no coinciden', async () => {
      // Arrange
      const bad = { ...dto, confirmPassword: 'Distinta1' };
      // Act
      const act = service.resetPassword(bad);
      // Assert
      await expect(act).rejects.toThrow('Las contraseñas no coinciden.');
      expect(users.findByEmail).not.toHaveBeenCalled();
    });

    it.each([
      ['el usuario no existe', null, null],
      ['no hay un código pendiente', aUser(), null],
      ['el código expiró', aUser(), { expiresAt: new Date(Date.now() - 1000) }],
    ])('rechaza si %s', async (_caso, user, code) => {
      // Arrange
      users.findByEmail.mockResolvedValue(user);
      codes.findOne.mockResolvedValue(code);
      // Act
      const act = service.resetPassword(dto);
      // Assert
      await expect(act).rejects.toThrow(BadRequestException);
      expect(users.updatePassword).not.toHaveBeenCalled();
    });
  });

  describe('vigencia del refresh token guardado', () => {
    it.each([
      ['45s', 45_000],
      ['15m', 900_000],
      ['2h', 7_200_000],
      ['7d', 604_800_000],
      ['formato-raro', 2_592_000_000],
    ])('JWT_REFRESH_EXPIRES_IN=%s', async (value, ms) => {
      // Arrange
      const previous = process.env.JWT_REFRESH_EXPIRES_IN;
      process.env.JWT_REFRESH_EXPIRES_IN = value;
      users.findByEmail.mockResolvedValue(null);
      users.create.mockResolvedValue(aUser());
      const before = Date.now();
      // Act
      await service.register({ email: 'ana@olea.app', password: 'Clave1234' });
      const after = Date.now();
      process.env.JWT_REFRESH_EXPIRES_IN = previous;
      // Assert
      const { expiresAt } = tokens.save.mock.calls[0][0];
      expect(expiresAt.getTime()).toBeGreaterThanOrEqual(before + ms);
      expect(expiresAt.getTime()).toBeLessThanOrEqual(after + ms);
    });
  });
});
