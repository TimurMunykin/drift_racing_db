import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ScraperScheduler } from './scraper.scheduler';
import { ScraperService } from './scraper.service';
import { SourceFetcherService } from './source-fetcher.service';

@Module({
  imports: [PrismaModule],
  providers: [ScraperService, SourceFetcherService, ScraperScheduler],
  exports: [ScraperService],
})
export class ScraperModule {}
