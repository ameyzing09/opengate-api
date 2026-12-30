import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MinLength } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({
    required: false,
    description: 'Required for native clients (`X-OpenGate-Client: native`)',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  refreshToken?: string;
}
