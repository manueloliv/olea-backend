import { ForgotPasswordDto } from '../../../src/modules/auth/dto/forgot-password.dto';
import { LoginDto } from '../../../src/modules/auth/dto/login.dto';
import { RefreshTokenDto } from '../../../src/modules/auth/dto/refresh-token.dto';
import { RegisterDto } from '../../../src/modules/auth/dto/register.dto';
import { ResetPasswordDto } from '../../../src/modules/auth/dto/reset-password.dto';
import { validate } from '../../support/validate';

const email = 'ana@olea.app';
const password = 'Clave1234';

describe.each([
  ['RegisterDto', RegisterDto, { email, password }],
  ['LoginDto', LoginDto, { email, password }],
  ['ForgotPasswordDto', ForgotPasswordDto, { email }],
  ['ResetPasswordDto', ResetPasswordDto, { email, code: '123456', newPassword: password, confirmPassword: password }],
  ['RefreshTokenDto', RefreshTokenDto, { refreshToken: 'abc' }],
] as [string, any, Record<string, string>][])('%s', (_name, Dto, valid) => {
  it('acepta datos válidos', async () => {
    // Arrange
    const payload = { ...valid };
    // Act
    const result = await validate(Dto, payload);
    // Assert
    expect(result.ok).toBe(true);
  });

  it.each(Object.keys(valid))('exige el campo %s', async (field) => {
    // Arrange
    const payload: any = { ...valid };
    delete payload[field];
    // Act
    const result = await validate(Dto, payload);
    // Assert
    expect(result.ok).toBe(false);
    const expected = field === 'code' ? /6 dígitos/ : new RegExp(field === 'password' ? 'password|ontraseña' : field);
    expect(result.errors).toMatch(expected);
  });

  it('rechaza propiedades no declaradas', async () => {
    // Arrange
    const payload = { ...valid, role: 'admin' };
    // Act
    const result = await validate(Dto, payload);
    // Assert
    expect(result.errors).toContain('property role should not exist');
  });
});

describe('Reglas de correo y contraseña', () => {
  it('normaliza el correo (espacios y mayúsculas)', async () => {
    // Arrange
    const payload = { email: '  ANA@Olea.APP ', password };
    // Act
    const result = await validate(RegisterDto, payload);
    // Assert
    expect(result.value.email).toBe(email);
  });

  it.each(['ana', 'ana@', '@olea.app', `${'a'.repeat(250)}@olea.app`])('rechaza el correo %s', async (bad) => {
    // Arrange
    const payload = { email: bad, password };
    // Act
    const result = await validate(RegisterDto, payload);
    // Assert
    expect(result.ok).toBe(false);
  });

  it.each([
    ['corta', 'ab12'],
    ['sin números', 'abcdefgh'],
    ['sin letras', '12345678'],
    ['de más de 72 caracteres', `a1${'x'.repeat(71)}`],
  ])('rechaza una contraseña %s', async (_caso, bad) => {
    // Arrange
    const payload = { email, password: bad };
    // Act
    const result = await validate(RegisterDto, payload);
    // Assert
    expect(result.ok).toBe(false);
  });

  it.each(['12345', '1234567', '12a456', ''])('rechaza el código "%s"', async (code) => {
    // Arrange
    const payload = { email, code, newPassword: password, confirmPassword: password };
    // Act
    const result = await validate(ResetPasswordDto, payload);
    // Assert
    expect(result.errors).toContain('6 dígitos');
  });
});
