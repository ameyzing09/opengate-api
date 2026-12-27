import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  ExpensePaymentMode,
  MaintenanceBillStatus,
  SocietyExpenseCategory,
} from '../../../common/enums/ledger.enum.js';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const PERIOD = /^\d{4}-\d{2}$/;

export class GenerateBillsDto {
  @ApiProperty({ example: '2026-12' })
  @Matches(PERIOD)
  billingPeriod!: string;

  @ApiProperty({ description: 'Bill amount in integer paise' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  amountPaise!: number;

  @ApiProperty({ example: '2026-12-15' })
  @IsISO8601()
  dueDate!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  flatIds?: string[];
}

export class ListBillsQueryDto {
  @ApiPropertyOptional({ example: '2026-12' })
  @IsOptional()
  @Matches(PERIOD)
  billingPeriod?: string;

  @ApiPropertyOptional({ enum: MaintenanceBillStatus })
  @IsOptional()
  @IsEnum(MaintenanceBillStatus)
  status?: MaintenanceBillStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  flatId?: string;
}

export class RecordPaymentDto {
  @ApiProperty({ description: 'Payment amount in integer paise' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  paymentAmountPaise!: number;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  paymentRef?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  paidAt?: string;
}

export class IssueNocDto {
  @ApiProperty({ maxLength: 200 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  purpose!: string;
}

export class ListExpensesQueryDto {
  @ApiPropertyOptional({ enum: SocietyExpenseCategory })
  @IsOptional()
  @IsEnum(SocietyExpenseCategory)
  category?: SocietyExpenseCategory;

  @ApiPropertyOptional({ example: '2026-12' })
  @IsOptional()
  @Matches(PERIOD)
  month?: string;
}

export class LedgerSummaryQueryDto {
  @ApiPropertyOptional({ example: '2026-12' })
  @IsOptional()
  @Matches(PERIOD)
  month?: string;
}

export class CreateExpenseDto {
  @ApiProperty({ maxLength: 140 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(140)
  title!: string;

  @ApiProperty({ enum: SocietyExpenseCategory })
  @IsEnum(SocietyExpenseCategory)
  category!: SocietyExpenseCategory;

  @ApiProperty({ maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  vendorName!: string;

  @ApiProperty({ description: 'Expense amount in integer paise' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  amountPaise!: number;

  @ApiProperty({ example: '2026-12-01' })
  @IsISO8601()
  expenseDate!: string;

  @ApiProperty({ enum: ExpensePaymentMode })
  @IsEnum(ExpensePaymentMode)
  paymentMode!: ExpensePaymentMode;

  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  referenceNumber?: string;
}
