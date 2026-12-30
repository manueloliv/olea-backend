import { IsEmail, MaxLength } from 'class-validator';
import { TrimAndLowercase } from '../../../common/validators/sanitize';

export class ForgotPasswordDto {
  @TrimAndLowercase()
  @IsEmail()
  @MaxLength(255)
  email: string;
}
