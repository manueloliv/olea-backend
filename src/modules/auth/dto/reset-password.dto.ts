import { IsEmail, Matches, MaxLength, MinLength } from 'class-validator';
import { TrimAndLowercase } from '../../../common/validators/sanitize';

const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).+$/;

export class ResetPasswordDto {
  @TrimAndLowercase()
  @IsEmail()
  @MaxLength(255)
  email: string;

  // Exactamente 6 dígitos numéricos, como se definió con el cliente.
  @Matches(/^\d{6}$/, { message: 'El código debe tener exactamente 6 dígitos.' })
  code: string;

  @MinLength(8)
  @MaxLength(72)
  @Matches(PASSWORD_PATTERN, { message: 'La contraseña debe incluir al menos una letra y un número.' })
  newPassword: string;

  @MinLength(8)
  @MaxLength(72)
  confirmPassword: string;
}
