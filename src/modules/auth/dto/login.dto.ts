import { IsEmail, MaxLength, MinLength } from 'class-validator';
import { TrimAndLowercase } from '../../../common/validators/sanitize';

export class LoginDto {
  @TrimAndLowercase()
  @IsEmail()
  @MaxLength(255)
  email: string;

  @MinLength(8)
  @MaxLength(72)
  password: string;
}
