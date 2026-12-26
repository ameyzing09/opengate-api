import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';
import {
  AttendanceDirection,
  DailyHelpRole,
} from '../../../common/enums/daily-help.enum.js';

export class CreateDailyHelpDto {
  @ApiProperty()
  @IsString()
  @Length(1, 120)
  fullName!: string;

  @ApiProperty({ enum: DailyHelpRole })
  @IsEnum(DailyHelpRole)
  role!: DailyHelpRole;

  @ApiProperty({ required: false })
  @IsOptional()
  @Matches(/^\+?[0-9 ()-]{8,20}$/)
  phone?: string;

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  flatIds?: string[];
}

export class LinkFlatDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  flatId!: string;
}

export class CheckInOutDto {
  @ApiProperty({ description: '6-digit PIN or OPENGATE:HELP:<token> QR payload' })
  @IsString()
  @Length(6, 64)
  pinOrQrToken!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  clientIdempotencyKey!: string;

  @ApiProperty({ enum: AttendanceDirection, required: false })
  @IsOptional()
  @IsEnum(AttendanceDirection)
  direction?: AttendanceDirection;
}
