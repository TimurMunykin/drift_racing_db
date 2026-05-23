import { ApiProperty } from '@nestjs/swagger';

export class EventResponseDto {
  @ApiProperty({ example: '769ea7d8-d189-499e-9a04-855a8f83b72a' })
  id!: string;

  @ApiProperty({ example: 'formula-drift' })
  seriesSlug!: string;

  @ApiProperty({ example: 'Formula Drift' })
  seriesName!: string;

  @ApiProperty({ example: 'Road Atlanta' })
  title!: string;

  @ApiProperty({ example: '2026-05-08', type: String, format: 'date' })
  startsAt!: string;

  @ApiProperty({ example: '2026-05-09', type: String, format: 'date' })
  endsAt!: string;

  @ApiProperty({ example: 'United States' })
  country!: string;

  @ApiProperty({ example: 'Braselton, GA' })
  city!: string;

  @ApiProperty({ example: 'https://www.formulad.com/schedule' })
  sourceUrl!: string;

  @ApiProperty({ example: true })
  isActive!: boolean;
}
