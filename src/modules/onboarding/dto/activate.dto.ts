import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  ActivationMode,
  RegistrationResidentType,
} from '../../../common/enums/onboarding.enum.js';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class ActivateAccountDto {
  @ApiProperty({ enum: ActivationMode })
  @IsEnum(ActivationMode)
  mode!: ActivationMode;

  @Transform(trim)
  @IsString()
  @MinLength(1)
  wing!: string;

  @Transform(trim)
  @IsString()
  @MinLength(1)
  flatNumber!: string;

  @Transform(trim)
  @IsString()
  @MinLength(8)
  @MaxLength(16)
  code!: string;

  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  displayName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @Transform(trim)
  @IsEmail()
  email?: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceLabel?: string;
}

export class RegisterRequestDto {
  @Transform(trim)
  @IsString()
  @MinLength(1)
  wing!: string;

  @Transform(trim)
  @IsString()
  @MinLength(1)
  flatNumber!: string;

  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  displayName!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @Transform(trim)
  @IsEmail()
  email?: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password!: string;

  @IsEnum(RegistrationResidentType)
  residentType!: RegistrationResidentType;
}

export class GuardRedeemDto {
  @IsString()
  @MinLength(8)
  token!: string;
}

export class FlatsStructureQueryDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(/^[A-Z0-9]{6,12}$/)
  societyCode!: string;
}
