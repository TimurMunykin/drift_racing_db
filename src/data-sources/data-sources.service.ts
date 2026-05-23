import { Injectable } from '@nestjs/common';
import { DataSourceStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { calculateSourceStatus } from './source-status';
import {
  ApiSourceStatus,
  DataSourceResponseDto,
} from './dto/data-source-response.dto';

@Injectable()
export class DataSourcesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<DataSourceResponseDto[]> {
    const dataSources = await this.prisma.dataSource.findMany({
      include: { series: true },
      orderBy: [{ series: { name: 'asc' } }, { sourceUrl: 'asc' }],
    });

    return dataSources.map((dataSource) => {
      const status =
        dataSource.status === DataSourceStatus.BROKEN
          ? DataSourceStatus.BROKEN
          : calculateSourceStatus({
              lastSuccessfulSyncAt: dataSource.lastSuccessfulSyncAt,
              staleAfterHours: dataSource.staleAfterHours,
            });

      return {
        seriesSlug: dataSource.series.slug,
        sourceUrl: dataSource.sourceUrl,
        status: toApiStatus(status),
        lastSuccessfulSyncAt: dataSource.lastSuccessfulSyncAt,
        lastAttemptAt: dataSource.lastAttemptAt,
        lastError: dataSource.lastError,
        staleAfterHours: dataSource.staleAfterHours,
      };
    });
  }
}

function toApiStatus(status: DataSourceStatus): ApiSourceStatus {
  return status.toLowerCase() as ApiSourceStatus;
}
