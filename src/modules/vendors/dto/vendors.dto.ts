import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { VendorServiceCategory } from '../../../common/enums/vendor.enum.js';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class ListVendorsQueryDto {
  @ApiPropertyOptional({ enum: VendorServiceCategory })
  @IsOptional()
  @IsEnum(VendorServiceCategory)
  serviceCategory?: VendorServiceCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  q?: string;
}

export class CreateVendorDto {
  @ApiProperty({ maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ enum: VendorServiceCategory })
  @IsEnum(VendorServiceCategory)
  serviceCategory!: VendorServiceCategory;

  @ApiProperty({ maxLength: 100 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  contactPerson!: string;

  @ApiProperty({ maxLength: 20 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  phone!: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsEmail()
  @MaxLength(120)
  email?: string;

  @ApiPropertyOptional({ maxLength: 20 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  gstNumber?: string;
}

export class UpdateVendorDto {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ enum: VendorServiceCategory })
  @IsOptional()
  @IsEnum(VendorServiceCategory)
  serviceCategory?: VendorServiceCategory;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  contactPerson?: string;

  @ApiPropertyOptional({ maxLength: 20 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsEmail()
  @MaxLength(120)
  email?: string;

  @ApiPropertyOptional({ maxLength: 20 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  gstNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateAmcContractDto {
  @ApiProperty({ maxLength: 140 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(140)
  contractTitle!: string;

  @ApiProperty({ example: '2026-01-01' })
  @IsISO8601()
  startDate!: string;

  @ApiProperty({ example: '2026-12-31' })
  @IsISO8601()
  endDate!: string;

  @ApiProperty({ description: 'Annual cost in integer paise' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  annualCostPaise!: number;

  @ApiProperty({ maxLength: 60, example: 'MONTHLY' })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  serviceFrequency!: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class CreateServiceLogDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  contractId?: string;

  @ApiProperty({ example: '2026-12-01' })
  @IsISO8601()
  servicedAt!: string;

  @ApiProperty({ maxLength: 500 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  summary!: string;
}

export class ExpiringAmcQueryDto {
  @ApiPropertyOptional({ default: 30, minimum: 1, maximum: 180 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(180)
  withinDays?: number;
}
