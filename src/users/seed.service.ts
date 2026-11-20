import { Inject, Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { FIXFLOW_STORE, IFixFlowStore } from '../storage';
import { UserRole } from '../shared/enums';

@Injectable()
export class SeedService implements OnModuleInit {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: IFixFlowStore,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Automatically seeds initial accounts and categories when the server boots,
   * guaranteeing that the in-memory store contains demo data in the same process.
   */
  async onModuleInit() {
    const autoSeed =
      this.configService.get<string>('AUTO_SEED', 'true') === 'true';
    if (autoSeed) {
      await this.seed();
    }
  }

  /**
   * Seeds demo data. If force is true, clears the store first.
   */
  async seed(force = false): Promise<void> {
    // If store is a test mock that does not implement category/user methods, exit gracefully
    if (
      !this.store ||
      typeof this.store.findAllCategories !== 'function' ||
      typeof this.store.findAllUsers !== 'function'
    ) {
      return;
    }

    if (force) {
      this.store.clear();
      this.logger.log('Storage cleared for fresh seeding.');
    }

    // 1. Seed Categories if none exist
    let categories = this.store.findAllCategories();
    if (categories.length === 0) {
      this.store.createCategory({
        name: 'Electrical',
        description:
          'Electrical wiring, switches, lighting, and power outlets',
        isActive: true,
      }); // ID: 1

      this.store.createCategory({
        name: 'Plumbing',
        description:
          'Water pipes, drainage, washrooms, and leakage repairs',
        isActive: true,
      }); // ID: 2

      this.store.createCategory({
        name: 'IT Support',
        description:
          'Campus networks, projectors, WiFi, and lab workstations',
        isActive: true,
      }); // ID: 3

      this.store.createCategory({
        name: 'Furniture',
        description:
          'Desks, chairs, whiteboards, and door/window fittings',
        isActive: true,
      }); // ID: 4

      categories = this.store.findAllCategories();
      this.logger.log(`Seeded ${categories.length} categories.`);
    }

    // 2. Seed Users if none exist
    const users = this.store.findAllUsers();
    if (users.length === 0) {
      const demoPassword = this.configService.get<string>(
        'DEMO_PASSWORD',
        'Password123',
      );
      const passwordHash = await bcrypt.hash(demoPassword, 10);

      // Requesters (2)
      this.store.createUser({
        fullName: 'Requester One',
        email: 'requester1@fixflow.com',
        passwordHash,
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      }); // ID: 1

      this.store.createUser({
        fullName: 'Requester Two',
        email: 'requester2@fixflow.com',
        passwordHash,
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      }); // ID: 2

      // Technicians (3) with supported categories
      this.store.createUser({
        fullName: 'Technician Electrical & IT',
        email: 'tech1@fixflow.com',
        passwordHash,
        role: UserRole.TECHNICIAN,
        supportedCategoryIds: [1, 3], // Electrical, IT Support
        createdAt: new Date(),
      }); // ID: 3

      this.store.createUser({
        fullName: 'Technician Plumbing & Furniture',
        email: 'tech2@fixflow.com',
        passwordHash,
        role: UserRole.TECHNICIAN,
        supportedCategoryIds: [2, 4], // Plumbing, Furniture
        createdAt: new Date(),
      }); // ID: 4

      this.store.createUser({
        fullName: 'Technician Electrical & Plumbing',
        email: 'tech3@fixflow.com',
        passwordHash,
        role: UserRole.TECHNICIAN,
        supportedCategoryIds: [1, 2], // Electrical, Plumbing
        createdAt: new Date(),
      }); // ID: 5

      // Dispatcher (1)
      this.store.createUser({
        fullName: 'Campus Facilities Dispatcher',
        email: 'dispatcher@fixflow.com',
        passwordHash,
        role: UserRole.DISPATCHER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      }); // ID: 6

      this.logger.log('Seeded 6 demonstration user accounts.');
    }
  }
}
