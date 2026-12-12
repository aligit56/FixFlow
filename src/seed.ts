// ============================================
// Seed Script
// ============================================
// Run with: npm run seed
//
// Populates demonstration accounts, categories, and service requests
// in the FixFlow system.
// ============================================

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { SeedService } from './users/seed.service';

async function runSeed() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const seedService = app.get(SeedService);

  console.log('Seeding FixFlow demonstration data...');
  await seedService.seed(false, true);
  console.log(
    'Missing demonstration accounts, categories, and service requests seeded successfully.',
  );

  await app.close();
}

runSeed().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
