import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  CommitteeOfficeRole,
  GovernanceDocCategory,
  GovernanceDocVisibility,
} from '../../../common/enums/governance.enum.js';
import { Role } from '../../../common/enums/role.enum.js';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class ListGovernanceDocsQueryDto {
  @ApiPropertyOptional({ enum: GovernanceDocCategory })
  @IsOptional()
  @IsEnum(GovernanceDocCategory)
  category?: GovernanceDocCategory;

  @ApiPropertyOptional({ enum: GovernanceDocVisibility })
  @IsOptional()
  @IsEnum(GovernanceDocVisibility)
  visibility?: GovernanceDocVisibility;
}

export class UploadGovernanceDocFieldsDto {
  @ApiProperty({ maxLength: 140 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(140)
  title!: string;

  @ApiProperty({ enum: GovernanceDocCategory })
  @IsEnum(GovernanceDocCategory)
  category!: GovernanceDocCategory;

  @ApiProperty({ enum: GovernanceDocVisibility })
  @IsEnum(GovernanceDocVisibility)
  visibility!: GovernanceDocVisibility;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiPropertyOptional({ example: '2026-04-01' })
  @IsOptional()
  @IsISO8601()
  documentDate?: string;
}

export class CreateCommitteeHandoverDto {
  @ApiProperty({ enum: CommitteeOfficeRole })
  @IsEnum(CommitteeOfficeRole)
  roleTransferred!: CommitteeOfficeRole;

  @ApiProperty()
  @IsUUID()
  fromUserId!: string;

  @ApiProperty()
  @IsUUID()
  toUserId!: string;

  @ApiProperty({ maxLength: 500 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  handoverNote!: string;
}

const ELIGIBLE_ROLES = [
  Role.CHAIRMAN,
  Role.SECRETARY,
  Role.TREASURER,
  Role.RESIDENT,
] as const;

export class EligibleHandoverUserDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  displayName!: string;

  @ApiProperty({ enum: ELIGIBLE_ROLES })
  role!: (typeof ELIGIBLE_ROLES)[number];

  @ApiProperty({ type: String, nullable: true, example: 'B-304' })
  flatLabel!: string | null;
}

export class EligibleHandoverUserListDto {
  @ApiProperty({ type: [EligibleHandoverUserDto] })
  data!: EligibleHandoverUserDto[];

  @ApiProperty({ description: 'API release version' })
  version!: string;
}
