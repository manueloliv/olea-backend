import { Column, Entity, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';

/** Código numérico de 6 dígitos para recuperar contraseña, válido por 10 minutos. */
@Entity('password_reset_codes')
@Index('idx_password_reset_codes_user_id', ['userId'])
export class PasswordResetCode extends BaseEntity {
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'user_id' })
  userId: string;

  /** Hash bcrypt del código: el valor real solo viaja en el correo. */
  @Column({ length: 60 })
  code: string;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ default: false })
  used: boolean;
}
