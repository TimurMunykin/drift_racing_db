import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';

export const EventStatus = {
  All: 'all',
  Upcoming: 'upcoming',
  Past: 'past',
} as const;

export type EventStatus = (typeof EventStatus)[keyof typeof EventStatus];

export class EventsQueryDto {
  @ApiPropertyOptional({
    enum: EventStatus,
    default: EventStatus.All,
    example: EventStatus.All,
  })
  @IsEnum(EventStatus)
  @IsOptional()
  status?: EventStatus = EventStatus.All;

  @ApiPropertyOptional({ example: 'drift-masters' })
  @IsString()
  @IsOptional()
  series?: string;
}
