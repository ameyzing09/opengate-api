import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MinLength } from 'class-validator';

export class LogoutDto {
  @ApiProperty({
    required: false,
    description: 'Native clients send the refresh token to revoke',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  refreshToken?: string;
}
