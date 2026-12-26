import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsISO8601, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateGuestPassDto {
  @ApiProperty({ example: 'Aarav Mehta', maxLength: 100 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  guestName!: string;

  @ApiProperty({ example: '2026-12-27T10:00:00.000Z' })
  @IsISO8601()
  validFrom!: string;

  @ApiProperty({
    example: '2026-12-27T22:00:00.000Z',
    description:
      'Must be after validFrom, at most 72h later, and in the future.',
  })
  @IsISO8601()
  validUntil!: string;
}
