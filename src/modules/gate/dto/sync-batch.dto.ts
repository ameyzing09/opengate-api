import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, ValidateNested } from 'class-validator';
import { CreateGateEntryDto } from './create-gate-entry.dto.js';

export class SyncBatchDto {
  @ApiProperty({ type: [CreateGateEntryDto], maxItems: 50 })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CreateGateEntryDto)
  entries!: CreateGateEntryDto[];
}
