import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MinLength,
} from 'class-validator';
import { DeliveryPartner } from '../../../common/enums/delivery-partner.enum.js';
import { PHOTO_KEY_PATTERN } from '../../../infrastructure/storage/image-upload.validator.js';
import { GateEntryType } from '../../../common/enums/gate-entry-type.enum.js';

export class CreateGateEntryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  clientIdempotencyKey!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  flatId!: string;

  @ApiProperty({ enum: GateEntryType })
  @IsEnum(GateEntryType)
  entryType!: GateEntryType;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MinLength(1)
  visitorName?: string;

  @ApiProperty({ enum: DeliveryPartner, required: false })
  @IsOptional()
  @IsEnum(DeliveryPartner)
  deliveryPartner?: DeliveryPartner;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  vehicleNumber?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @Matches(PHOTO_KEY_PATTERN)
  photoObjectKey?: string;

  @ApiProperty({ default: false })
  @IsBoolean()
  isOfflineCaptured!: boolean;

  @ApiProperty()
  @IsISO8601()
  clientCapturedAt!: string;
}
