import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MinLength,
} from 'class-validator';
import { VehicleType } from '../../../common/enums/vehicle-type.enum.js';

const PLATE_INPUT = /^[A-Za-z0-9][A-Za-z0-9 -]{2,14}[A-Za-z0-9]$/;

export class CreateVehicleDto {
  @ApiProperty({ required: false, format: 'uuid', description: 'Required for committee; residents use their own flat' })
  @IsOptional()
  @IsUUID()
  flatId?: string;

  @ApiProperty({ example: 'MH 12 AB 1234' })
  @IsString()
  @Matches(PLATE_INPUT)
  plateNumber!: string;

  @ApiProperty({ enum: VehicleType })
  @IsEnum(VehicleType)
  vehicleType!: VehicleType;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @Length(1, 80)
  makeModel?: string;

  @ApiProperty({ required: false, description: 'Committee only' })
  @IsOptional()
  @IsString()
  @Length(1, 32)
  stickerNumber?: string;
}

export class UpdateVehicleDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @Matches(PLATE_INPUT)
  plateNumber?: string;

  @ApiProperty({ enum: VehicleType, required: false })
  @IsOptional()
  @IsEnum(VehicleType)
  vehicleType?: VehicleType;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MinLength(1)
  makeModel?: string;

  @ApiProperty({ required: false, description: 'Committee only' })
  @IsOptional()
  @IsString()
  @Length(1, 32)
  stickerNumber?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class SearchVehicleQueryDto {
  @ApiProperty({ example: 'AB12' })
  @IsString()
  @Length(2, 20)
  q!: string;
}
