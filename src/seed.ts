// ============================================
// Seed Script
// ============================================
// Run with: npm run seed
//
// Populates demonstration accounts and categories
// in the FixFlow system.
// ============================================

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { SeedService } from './users/seed.service';

async function runSeed() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const seedService = app.get(SeedService);

  console.log('Seeding FixFlow demonstration data...');
  await seedService.seed(true);
  console.log('Demonstration accounts and categories seeded successfully.');

  await app.close();
}

runSeed().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
