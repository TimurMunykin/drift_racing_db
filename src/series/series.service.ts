import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SeriesResponseDto } from './dto/series-response.dto';

@Injectable()
export class SeriesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<SeriesResponseDto[]> {
    const series = await this.prisma.series.findMany({
      orderBy: { name: 'asc' },
    });

    return series.map((item) => ({
      slug: item.slug,
      name: item.name,
      sourceUrl: item.sourceUrl,
    }));
  }
}
