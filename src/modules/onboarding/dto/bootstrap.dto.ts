import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class FoundingOfficerDto {
  @ApiProperty({ maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  displayName!: string;

  @ApiPropertyOptional({ maxLength: 20 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsEmail()
  @MaxLength(120)
  email?: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password!: string;
}

export class BootstrapAmenityDto {
  @ApiProperty({ maxLength: 80 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  location?: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1439)
  openMinute!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1440)
  closeMinute!: number;
}

export class BootstrapSocietyDto {
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  societyName!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(/^[A-Z0-9]{6,12}$/)
  societyCode!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  registrationNumber?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  address?: string;

  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  publicBaseUrl!: string;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  defaultLocale?: string;

  @IsArray()
  @IsString({ each: true })
  gateNames!: string[];

  @IsOptional()
  @IsBoolean()
  selfRegistrationEnabled?: boolean;

  @ValidateNested()
  @Type(() => FoundingOfficerDto)
  chairman!: FoundingOfficerDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => FoundingOfficerDto)
  secretary?: FoundingOfficerDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => FoundingOfficerDto)
  treasurer?: FoundingOfficerDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BootstrapAmenityDto)
  amenities?: BootstrapAmenityDto[];
}
