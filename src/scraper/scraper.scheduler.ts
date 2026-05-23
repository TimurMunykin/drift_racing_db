import { Inject, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ScraperService } from './scraper.service';

@Injectable()
export class ScraperScheduler {
  constructor(
    @Inject(ScraperService)
    private readonly scraperService: ScraperService,
  ) {}

  @Cron('0 3 * * *', { timeZone: 'UTC' })
  async syncDaily(): Promise<void> {
    await this.scraperService.syncAll();
  }
}
