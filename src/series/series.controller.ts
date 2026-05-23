import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { SeriesResponseDto } from './dto/series-response.dto';
import { SeriesService } from './series.service';

@ApiTags('series')
@Controller({ path: 'series', version: '1' })
export class SeriesController {
  constructor(private readonly seriesService: SeriesService) {}

  @Get()
  @ApiOkResponse({ type: SeriesResponseDto, isArray: true })
  findAll(): Promise<SeriesResponseDto[]> {
    return this.seriesService.findAll();
  }
}
