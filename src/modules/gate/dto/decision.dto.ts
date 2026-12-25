import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { GateEntryStatus } from '../../../common/enums/gate-entry-status.enum.js';

export class GateEntryDecisionDto {
  @ApiProperty({
    enum: [GateEntryStatus.APPROVED, GateEntryStatus.DENIED, GateEntryStatus.LEAVE_AT_GATE],
  })
  @IsEnum(GateEntryStatus)
  status!: GateEntryStatus;
}
