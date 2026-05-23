import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { DataSourceResponseDto } from './dto/data-source-response.dto';
import { DataSourcesService } from './data-sources.service';

@ApiTags('data-sources')
@Controller({ path: 'data-sources', version: '1' })
export class DataSourcesController {
  constructor(private readonly dataSourcesService: DataSourcesService) {}

  @Get()
  @ApiOkResponse({ type: DataSourceResponseDto, isArray: true })
  findAll(): Promise<DataSourceResponseDto[]> {
    return this.dataSourcesService.findAll();
  }
}
