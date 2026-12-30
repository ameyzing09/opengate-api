import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { FlatsStructureQueryDto } from './dto/activate.dto.js';
import { PublicDiscoveryService } from './public-discovery.service.js';
import type {
  FlatStructureWingDto,
  SocietyInfoDto,
} from './onboarding.types.js';

@ApiTags('public')
@Controller('api/v1/public')
export class PublicController {
  constructor(private readonly discovery: PublicDiscoveryService) {}

  @Get('society-info')
  @ApiOkResponse({ description: 'Zero-PII society bootstrap status' })
  societyInfo(): Promise<SocietyInfoDto> {
    return this.discovery.societyInfo();
  }

  @Get('flats-structure')
  async flatsStructure(
    @Query() query: FlatsStructureQueryDto,
  ): Promise<{ data: FlatStructureWingDto[] }> {
    return { data: await this.discovery.flatsStructure(query.societyCode) };
  }
}
