import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  HelpdeskCategory,
  HelpdeskPriority,
  HelpdeskStatus,
} from '../../../common/enums/helpdesk.enum.js';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateHelpdeskTicketDto {
  @ApiProperty({ enum: HelpdeskCategory })
  @IsEnum(HelpdeskCategory)
  category!: HelpdeskCategory;

  @ApiProperty({ enum: HelpdeskPriority })
  @IsEnum(HelpdeskPriority)
  priority!: HelpdeskPriority;

  @ApiProperty({ maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  title!: string;

  @ApiProperty({ maxLength: 1500 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(1500)
  description!: string;

  @ApiPropertyOptional({ description: 'Token from POST /helpdesk/photos' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  issuePhotoKey?: string;
}

export class ListHelpdeskTicketsQueryDto {
  @ApiPropertyOptional({ enum: HelpdeskStatus })
  @IsOptional()
  @IsEnum(HelpdeskStatus)
  status?: HelpdeskStatus;

  @ApiPropertyOptional({ enum: HelpdeskCategory })
  @IsOptional()
  @IsEnum(HelpdeskCategory)
  category?: HelpdeskCategory;
}

export class AssignHelpdeskTicketDto {
  @ApiProperty({ maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  assignedToName!: string;
}

export class UpdateHelpdeskStatusDto {
  @ApiProperty({ enum: [HelpdeskStatus.ESCALATED, HelpdeskStatus.RESOLVED] })
  @IsEnum(HelpdeskStatus)
  status!: HelpdeskStatus.ESCALATED | HelpdeskStatus.RESOLVED;

  @ApiPropertyOptional({ maxLength: 1500 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1500)
  resolutionNote?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  resolutionPhotoKey?: string;
}

export class RateHelpdeskTicketDto {
  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  ratingComment?: string;
}

export class ReopenHelpdeskTicketDto {
  @ApiProperty({ maxLength: 500 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}
