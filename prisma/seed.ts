import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const seriesSeeds = [
  {
    slug: 'formula-drift',
    name: 'Formula Drift',
    sourceUrl: 'https://www.formulad.com/schedule',
  },
  {
    slug: 'drift-masters',
    name: 'Drift Masters',
    sourceUrl: 'https://dm.gp/seasons/drift-masters-2026/',
  },
  {
    slug: 'd1gp',
    name: 'D1GP',
    sourceUrl: 'https://d1gp.co.jp/',
  },
  {
    slug: 'rds-gp',
    name: 'RDS GP',
    sourceUrl: 'https://rdsgp.com/calendar/',
  },
];

async function main(): Promise<void> {
  for (const seriesSeed of seriesSeeds) {
    const series = await prisma.series.upsert({
      where: { slug: seriesSeed.slug },
      update: {
        name: seriesSeed.name,
        sourceUrl: seriesSeed.sourceUrl,
      },
      create: seriesSeed,
    });

    await prisma.dataSource.upsert({
      where: {
        seriesId_sourceUrl: {
          seriesId: series.id,
          sourceUrl: seriesSeed.sourceUrl,
        },
      },
      update: {
        staleAfterHours: 48,
      },
      create: {
        seriesId: series.id,
        sourceUrl: seriesSeed.sourceUrl,
        staleAfterHours: 48,
      },
    });
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
