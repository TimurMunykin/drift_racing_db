import { ApiProperty } from '@nestjs/swagger';

export class SeriesResponseDto {
  @ApiProperty({ example: 'formula-drift' })
  slug!: string;

  @ApiProperty({ example: 'Formula Drift' })
  name!: string;

  @ApiProperty({ example: 'https://www.formulad.com/schedule' })
  sourceUrl!: string;
}
