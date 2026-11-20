import { Module } from '@nestjs/common';
import { UsersService } from './users.service';
import { SeedService } from './seed.service';

@Module({
  providers: [UsersService, SeedService],
  exports: [UsersService, SeedService],
})
export class UsersModule {}
