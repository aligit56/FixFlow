import { Inject, Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { FIXFLOW_STORE, IFixFlowStore } from '../storage';
import { RequestPriority, RequestStatus, UserRole } from '../shared/enums';
import { ServiceRequest } from '../shared/models';

@Injectable()
export class SeedService implements OnModuleInit {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: IFixFlowStore,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Automatically seeds initial accounts and categories when the server boots.
   */
  async onModuleInit() {
    const autoSeed =
      this.configService.get<string>('AUTO_SEED', 'true') === 'true';
    if (autoSeed) {
      await this.seed(false, true);
    }
  }

  /**
   * Seeds demo accounts, categories, and optionally representative requests.
   * If force is true, clears the store first.
   */
  async seed(force = false, includeDemoRequests = false): Promise<void> {
    // If store is a test mock that does not implement category/user methods, exit gracefully
    if (
      !this.store ||
      typeof this.store.findAllCategories !== 'function' ||
      typeof this.store.findAllUsers !== 'function'
    ) {
      return;
    }

    await this.store.runInTransaction(() =>
      this.seedWithinTransaction(force, includeDemoRequests),
    );
  }

  private async seedWithinTransaction(
    force: boolean,
    includeDemoRequests: boolean,
  ): Promise<void> {
    if (force) {
      await this.store.clear();
      this.logger.log('Storage cleared for fresh seeding.');
    }

    // 1. Add any missing standard categories
    let categories = await this.store.findAllCategories();
    const standardCategories = [
      {
        name: 'Electrical',
        description:
          'Electrical wiring, switches, lighting, and power outlets',
      },
      {
        name: 'Plumbing',
        description: 'Water pipes, drainage, washrooms, and leakage repairs',
      },
      {
        name: 'IT Support',
        description: 'Campus networks, projectors, WiFi, and lab workstations',
      },
      {
        name: 'Furniture',
        description: 'Desks, chairs, whiteboards, and door/window fittings',
      },
    ];
    for (const standardCategory of standardCategories) {
      const exists = categories.some(
        (category) =>
          category.name.trim().toLowerCase() ===
          standardCategory.name.toLowerCase(),
      );
      if (!exists) {
        await this.store.createCategory({
          ...standardCategory,
          isActive: true,
        });
      }
    }
    categories = await this.store.findAllCategories();
    const categoryId = (name: string): number => {
      const category = categories.find(
        (item) => item.name.trim().toLowerCase() === name.toLowerCase(),
      );
      if (!category) {
        throw new Error(`Cannot seed demo data: missing ${name} category`);
      }
      return category.id;
    };
    this.logger.log(`Verified ${categories.length} categories.`);

    // 2. Seed Users if none exist
    const users = await this.store.findAllUsers();
    if (users.length === 0) {
      const demoPassword = this.configService.get<string>(
        'DEMO_PASSWORD',
        'Password123',
      );
      const passwordHash = await bcrypt.hash(demoPassword, 10);

      // Requesters (2)
      await this.store.createUser({
        fullName: 'Requester One',
        email: 'requester1@fixflow.com',
        passwordHash,
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      }); // ID: 1

      await this.store.createUser({
        fullName: 'Requester Two',
        email: 'requester2@fixflow.com',
        passwordHash,
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      }); // ID: 2

      // Technicians (3) with supported categories
      await this.store.createUser({
        fullName: 'Technician Electrical & IT',
        email: 'tech1@fixflow.com',
        passwordHash,
        role: UserRole.TECHNICIAN,
        supportedCategoryIds: [categoryId('Electrical'), categoryId('IT Support')],
        createdAt: new Date(),
      }); // ID: 3

      await this.store.createUser({
        fullName: 'Technician Plumbing & Furniture',
        email: 'tech2@fixflow.com',
        passwordHash,
        role: UserRole.TECHNICIAN,
        supportedCategoryIds: [categoryId('Plumbing'), categoryId('Furniture')],
        createdAt: new Date(),
      }); // ID: 4

      await this.store.createUser({
        fullName: 'Technician Electrical & Plumbing',
        email: 'tech3@fixflow.com',
        passwordHash,
        role: UserRole.TECHNICIAN,
        supportedCategoryIds: [categoryId('Electrical'), categoryId('Plumbing')],
        createdAt: new Date(),
      }); // ID: 5

      // Dispatcher (1)
      await this.store.createUser({
        fullName: 'Campus Facilities Dispatcher',
        email: 'dispatcher@fixflow.com',
        passwordHash,
        role: UserRole.DISPATCHER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      }); // ID: 6

      this.logger.log('Seeded 6 demonstration user accounts.');
    }

    if (
      includeDemoRequests &&
      typeof this.store.findAllServiceRequests === 'function' &&
      typeof this.store.findUserByEmail === 'function' &&
      typeof this.store.createServiceRequest === 'function' &&
      typeof this.store.createStatusHistory === 'function' &&
      typeof this.store.createAssignmentRecord === 'function' &&
      typeof this.store.createFeedback === 'function' &&
      (await this.store.findAllServiceRequests()).length === 0
    ) {
      await this.seedRepresentativeRequests();
    }
  }

  private async seedRepresentativeRequests(): Promise<void> {
    const requester1 = await this.store.findUserByEmail('requester1@fixflow.com');
    const requester2 = await this.store.findUserByEmail('requester2@fixflow.com');
    const technician1 = await this.store.findUserByEmail('tech1@fixflow.com');
    const technician2 = await this.store.findUserByEmail('tech2@fixflow.com');
    const dispatcher = await this.store.findUserByEmail('dispatcher@fixflow.com');
    const categories = await this.store.findAllCategories();
    const categoryId = (name: string): number => {
      const category = categories.find((item) => item.name === name);
      if (!category) {
        throw new Error(`Cannot seed demo requests: missing ${name} category`);
      }
      return category.id;
    };

    if (
      !requester1 ||
      !requester2 ||
      !technician1 ||
      !technician2 ||
      !dispatcher
    ) {
      throw new Error('Cannot seed demo requests: expected demo users are missing');
    }

    const now = Date.now();
    const examples: Array<{
      data: Omit<ServiceRequest, 'id'>;
      transitions: Array<{ status: RequestStatus; actorId: number; note: string }>;
    }> = [
      {
        data: {
          requesterId: requester1.id,
          title: 'Replace faulty lights in lecture hall',
          description: 'Several ceiling lights are flickering during lectures.',
          categoryId: categoryId('Electrical'),
          building: 'Engineering Block',
          room: 'LH-2',
          priority: RequestPriority.HIGH,
          status: RequestStatus.OPEN,
          assignedTechnicianId: null,
          resolvedByTechnicianId: null,
          createdAt: new Date(now - 5 * 60 * 60 * 1000),
          updatedAt: new Date(now - 5 * 60 * 60 * 1000),
        },
        transitions: [
          { status: RequestStatus.OPEN, actorId: requester1.id, note: 'Request created' },
        ],
      },
      {
        data: {
          requesterId: requester2.id,
          title: 'Repair leaking washroom tap',
          description: 'The sink tap in the second-floor washroom is leaking.',
          categoryId: categoryId('Plumbing'),
          building: 'Science Block',
          room: '204',
          priority: RequestPriority.MEDIUM,
          status: RequestStatus.ASSIGNED,
          assignedTechnicianId: technician2.id,
          resolvedByTechnicianId: null,
          createdAt: new Date(now - 4 * 60 * 60 * 1000),
          updatedAt: new Date(now - 3 * 60 * 60 * 1000),
        },
        transitions: [
          { status: RequestStatus.OPEN, actorId: requester2.id, note: 'Request created' },
          { status: RequestStatus.ASSIGNED, actorId: dispatcher.id, note: 'Assigned to technician' },
        ],
      },
      {
        data: {
          requesterId: requester1.id,
          title: 'Restore projector network connection',
          description: 'The classroom projector cannot connect to the campus network.',
          categoryId: categoryId('IT Support'),
          building: 'Computing Block',
          room: 'Lab 3',
          priority: RequestPriority.HIGH,
          status: RequestStatus.IN_PROGRESS,
          assignedTechnicianId: technician1.id,
          resolvedByTechnicianId: null,
          createdAt: new Date(now - 3 * 60 * 60 * 1000),
          updatedAt: new Date(now - 2 * 60 * 60 * 1000),
        },
        transitions: [
          { status: RequestStatus.OPEN, actorId: requester1.id, note: 'Request created' },
          { status: RequestStatus.ASSIGNED, actorId: dispatcher.id, note: 'Assigned to technician' },
          { status: RequestStatus.IN_PROGRESS, actorId: technician1.id, note: 'Work started by technician' },
        ],
      },
      {
        data: {
          requesterId: requester2.id,
          title: 'Repair broken classroom chair',
          description: 'A chair in the classroom has a loose backrest and is unsafe to use.',
          categoryId: categoryId('Furniture'),
          building: 'Administration Block',
          room: '108',
          priority: RequestPriority.LOW,
          status: RequestStatus.RESOLVED,
          assignedTechnicianId: technician2.id,
          resolvedByTechnicianId: technician2.id,
          createdAt: new Date(now - 2 * 60 * 60 * 1000),
          updatedAt: new Date(now - 30 * 60 * 1000),
        },
        transitions: [
          { status: RequestStatus.OPEN, actorId: requester2.id, note: 'Request created' },
          { status: RequestStatus.ASSIGNED, actorId: dispatcher.id, note: 'Assigned to technician' },
          { status: RequestStatus.IN_PROGRESS, actorId: technician2.id, note: 'Work started by technician' },
          { status: RequestStatus.RESOLVED, actorId: technician2.id, note: 'The chair backrest has been secured and tested.' },
        ],
      },
      {
        data: {
          requesterId: requester2.id,
          title: 'Replace damaged office door handle',
          description: 'The handle on the student services office door is damaged.',
          categoryId: categoryId('Furniture'),
          building: 'Student Services',
          room: '12',
          priority: RequestPriority.MEDIUM,
          status: RequestStatus.CLOSED,
          assignedTechnicianId: technician2.id,
          resolvedByTechnicianId: technician2.id,
          createdAt: new Date(now - 24 * 60 * 60 * 1000),
          updatedAt: new Date(now - 20 * 60 * 60 * 1000),
        },
        transitions: [
          { status: RequestStatus.OPEN, actorId: requester2.id, note: 'Request created' },
          { status: RequestStatus.ASSIGNED, actorId: dispatcher.id, note: 'Assigned to technician' },
          { status: RequestStatus.IN_PROGRESS, actorId: technician2.id, note: 'Work started by technician' },
          { status: RequestStatus.RESOLVED, actorId: technician2.id, note: 'The replacement handle is installed and operating properly.' },
          { status: RequestStatus.CLOSED, actorId: requester2.id, note: 'Completion confirmed by requester' },
        ],
      },
    ];

    for (const example of examples) {
      const request = await this.store.createServiceRequest(example.data);
      let previousStatus: RequestStatus | null = null;
      const duration =
        example.data.updatedAt.getTime() - example.data.createdAt.getTime();
      const transitionInterval =
        duration / Math.max(example.transitions.length - 1, 1);
      for (let index = 0; index < example.transitions.length; index += 1) {
        const transition = example.transitions[index];
        const transitionAt = new Date(
          example.data.createdAt.getTime() + index * transitionInterval,
        );
        await this.store.createStatusHistory({
          requestId: request.id,
          oldStatus: previousStatus,
          newStatus: transition.status,
          actorId: transition.actorId,
          note: transition.note,
          createdAt: transitionAt,
        });

        if (transition.status === RequestStatus.ASSIGNED) {
          const assignedTechnicianId = example.data.assignedTechnicianId;
          if (assignedTechnicianId === null) {
            throw new Error(
              'Cannot seed assignment history without an assigned technician',
            );
          }
          await this.store.createAssignmentRecord({
            requestId: request.id,
            technicianId: assignedTechnicianId,
            assignedById: dispatcher.id,
            assignedAt: transitionAt,
          });
        }
        previousStatus = transition.status;
      }

      if (request.status === RequestStatus.CLOSED) {
        await this.store.createFeedback({
          requestId: request.id,
          requesterId: requester2.id,
          technicianId: technician2.id,
          rating: 5,
          comment: 'The repair was completed promptly.',
          createdAt: new Date(example.data.updatedAt.getTime()),
        });
      }
    }

    this.logger.log(`Seeded ${examples.length} representative service requests.`);
  }
}
