import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsUUID, Length } from 'class-validator';

export class VerifyGuestPassDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  flatId!: string;

  @ApiProperty({ example: '482913' })
  @IsString()
  @Length(6, 6)
  otpCode!: string;
}
