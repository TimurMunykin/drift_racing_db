import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { toDateOnlyString } from '../common/date-only';
import { PrismaService } from '../prisma/prisma.service';
import { EventResponseDto } from './dto/event-response.dto';
import { EventsQueryDto, EventStatus } from './dto/events-query.dto';

type EventWithSeries = Prisma.EventGetPayload<{
  include: { series: true };
}>;

@Injectable()
export class EventsService {
  constructor(private readonly prisma: PrismaService) {}

  async findEvents(query: EventsQueryDto): Promise<EventResponseDto[]> {
    const where: Prisma.EventWhereInput = {};
    const status = query.status ?? EventStatus.All;

    if (query.series) {
      const series = await this.prisma.series.findUnique({
        where: { slug: query.series },
        select: { id: true },
      });

      if (!series) {
        throw new BadRequestException(`Unknown series: ${query.series}`);
      }

      where.seriesId = series.id;
    }

    if (status === EventStatus.Upcoming) {
      where.isActive = true;
      where.startsAt = { gte: getCurrentUtcDateOnly() };
    }

    if (status === EventStatus.Past) {
      where.startsAt = { lt: getCurrentUtcDateOnly() };
    }

    const events = await this.prisma.event.findMany({
      where,
      include: { series: true },
      orderBy: { startsAt: 'asc' },
    });

    return events.map((event) => this.toResponseDto(event));
  }

  private toResponseDto(event: EventWithSeries): EventResponseDto {
    return {
      id: event.id,
      seriesSlug: event.series.slug,
      seriesName: event.series.name,
      title: event.title,
      startsAt: toDateOnlyString(event.startsAt),
      endsAt: toDateOnlyString(event.endsAt),
      country: event.country,
      city: event.city,
      sourceUrl: event.sourceUrl,
      isActive: event.isActive,
    };
  }
}

function getCurrentUtcDateOnly(): Date {
  const now = new Date();

  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}
