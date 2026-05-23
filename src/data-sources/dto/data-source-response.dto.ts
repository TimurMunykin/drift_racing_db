import { ApiProperty } from '@nestjs/swagger';

export type ApiSourceStatus = 'healthy' | 'stale' | 'broken';

export class DataSourceResponseDto {
  @ApiProperty({ example: 'formula-drift' })
  seriesSlug!: string;

  @ApiProperty({ example: 'https://www.formulad.com/schedule' })
  sourceUrl!: string;

  @ApiProperty({ enum: ['healthy', 'stale', 'broken'], example: 'healthy' })
  status!: ApiSourceStatus;

  @ApiProperty({
    example: '2026-05-23T10:00:00.000Z',
    nullable: true,
    type: String,
    format: 'date-time',
  })
  lastSuccessfulSyncAt!: Date | null;

  @ApiProperty({
    example: '2026-05-23T10:00:00.000Z',
    nullable: true,
    type: String,
    format: 'date-time',
  })
  lastAttemptAt!: Date | null;

  @ApiProperty({ example: null, nullable: true, type: String })
  lastError!: string | null;

  @ApiProperty({ example: 48 })
  staleAfterHours!: number;
}
