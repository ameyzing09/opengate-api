import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'guard@opengate.local' })
  @IsString()
  @MinLength(1)
  identifier!: string;

  @ApiProperty({ description: 'Password or gate PIN' })
  @IsString()
  @MinLength(4)
  secret!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  deviceLabel?: string;
}