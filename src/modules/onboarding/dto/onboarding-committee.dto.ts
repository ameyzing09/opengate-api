import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  RegistrationRequestStatus,
  ReviewDecision,
  StructurePattern,
} from '../../../common/enums/onboarding.enum.js';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class StructurePlanDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @IsString({ each: true })
  wings!: string[];

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(80)
  startFloor!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(80)
  endFloor!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  flatsPerFloor!: number;

  @IsEnum(StructurePattern)
  pattern!: StructurePattern;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  skipFloors?: number[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  excludeFlats?: string[];
}

export class CsvImportDto {
  @ApiPropertyOptional({ description: 'UTF-8 CSV text when not using multipart' })
  @IsOptional()
  @IsString()
  csv?: string;
}

export class ListRequestsQueryDto {
  @IsOptional()
  @IsEnum(RegistrationRequestStatus)
  status?: RegistrationRequestStatus;
}

export class ReviewRequestDto {
  @IsEnum(ReviewDecision)
  decision!: ReviewDecision;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  rejectionReason?: string;
}

export class BulkApproveDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  requestIds!: string[];
}

export class CreateGuardDto {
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

  @Matches(/^\d{6}$/)
  pin!: string;
}

export class CreateFamilyInviteDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 6, default: 4 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(6)
  maxUses?: number;
}
