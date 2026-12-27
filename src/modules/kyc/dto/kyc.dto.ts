import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsIn,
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
import {
  KycDocType,
  KycVerificationStatus,
} from '../../../common/enums/kyc.enum.js';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateTenantLeaseDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  flatId?: string;

  @ApiProperty({ maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  tenantFullName!: string;

  @ApiProperty({ maxLength: 20 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  tenantPhone!: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsEmail()
  @MaxLength(120)
  tenantEmail?: string;

  @ApiProperty({ example: '2026-01-01' })
  @IsISO8601()
  leaseStartDate!: string;

  @ApiProperty({ example: '2026-12-31' })
  @IsISO8601()
  leaseEndDate!: string;

  @ApiPropertyOptional({ enum: [KycVerificationStatus.PENDING, KycVerificationStatus.VERIFIED] })
  @IsOptional()
  @IsIn([KycVerificationStatus.PENDING, KycVerificationStatus.VERIFIED])
  verificationStatus?: KycVerificationStatus.PENDING | KycVerificationStatus.VERIFIED;
}

export class ListLeasesQueryDto {
  @ApiPropertyOptional({ enum: KycVerificationStatus })
  @IsOptional()
  @IsEnum(KycVerificationStatus)
  status?: KycVerificationStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  flatId?: string;
}

export class ReviewLeaseDto {
  @ApiProperty({ enum: [KycVerificationStatus.VERIFIED, KycVerificationStatus.REJECTED] })
  @IsIn([KycVerificationStatus.VERIFIED, KycVerificationStatus.REJECTED])
  verificationStatus!:
    | KycVerificationStatus.VERIFIED
    | KycVerificationStatus.REJECTED;

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  rejectionReason?: string;
}

export class ExpiringLeasesQueryDto {
  @ApiPropertyOptional({ default: 30, minimum: 1, maximum: 180 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(180)
  withinDays?: number;
}

export class ListDocumentsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  flatId?: string;

  @ApiPropertyOptional({ enum: KycVerificationStatus })
  @IsOptional()
  @IsEnum(KycVerificationStatus)
  status?: KycVerificationStatus;
}

export class ReviewKycDocumentDto {
  @ApiProperty({ enum: [KycVerificationStatus.VERIFIED, KycVerificationStatus.REJECTED] })
  @IsIn([KycVerificationStatus.VERIFIED, KycVerificationStatus.REJECTED])
  verificationStatus!:
    | KycVerificationStatus.VERIFIED
    | KycVerificationStatus.REJECTED;

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  reviewNote?: string;
}

export class UploadKycDocumentFieldsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  flatId?: string;

  @ApiProperty({ enum: KycDocType })
  @IsEnum(KycDocType)
  docType!: KycDocType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tenantLeaseId?: string;
}
