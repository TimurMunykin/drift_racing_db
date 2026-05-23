import { Controller, Get, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { EventResponseDto } from './dto/event-response.dto';
import { EventsQueryDto, EventStatus } from './dto/events-query.dto';
import { EventsService } from './events.service';

@ApiTags('events')
@Controller({ path: 'events', version: '1' })
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Get()
  @ApiOkResponse({ type: EventResponseDto, isArray: true })
  @ApiBadRequestResponse({ description: 'Unknown series slug' })
  findEvents(@Query() query: EventsQueryDto): Promise<EventResponseDto[]> {
    return this.eventsService.findEvents(query);
  }

  @Get('upcoming')
  @ApiOkResponse({ type: EventResponseDto, isArray: true })
  @ApiBadRequestResponse({ description: 'Unknown series slug' })
  findUpcoming(@Query() query: EventsQueryDto): Promise<EventResponseDto[]> {
    return this.eventsService.findEvents({
      ...query,
      status: EventStatus.Upcoming,
    });
  }
}
