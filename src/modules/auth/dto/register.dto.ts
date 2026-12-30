import { IsEmail, Matches, MaxLength, MinLength } from 'class-validator';
import { TrimAndLowercase } from '../../../common/validators/sanitize';

// Espejado en el móvil (src/utils/validation.ts): min 8, máx 72 (límite
// de bcrypt), al menos una letra y un número.
const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).+$/;

export class RegisterDto {
  @TrimAndLowercase()
  @IsEmail()
  @MaxLength(255)
  email: string;

  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres.' })
  @MaxLength(72, { message: 'La contraseña no puede superar 72 caracteres.' })
  @Matches(PASSWORD_PATTERN, { message: 'La contraseña debe incluir al menos una letra y un número.' })
  password: string;
}
