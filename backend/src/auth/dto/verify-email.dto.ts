import { NormalizeEmail } from '../../common/utils/normalize-email';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class VerifyEmailDto {
  @ApiProperty({ example: 'maria@email.com' })
  @NormalizeEmail()
  @IsEmail()
  email: string;

  @ApiProperty({ example: '123456' })
  @Matches(/^\d{6}$/, { message: 'O código deve ter 6 dígitos' })
  code: string;

  @ApiPropertyOptional({ description: 'Devolvido no cadastro (ou no 403 do login). Obrigatório para confirmar conta nova' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  signupToken?: string;
}
