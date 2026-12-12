// ============================================
// FixFlow - Reports Service
// ============================================
// Derives real-time operational summaries and
// role-based dashboards from FIXFLOW_STORE.
// Handles zero/empty states safely without mutating data.
// ============================================

import { Inject, Injectable } from '@nestjs/common';
import { FIXFLOW_STORE, IFixFlowStore } from '../storage';
import { RequestPriority, RequestStatus, UserRole } from '../shared/enums';
import { SafeUser } from '../shared/models';
import {
  CategorySummary,
  DispatcherDashboard,
  RequesterDashboard,
  TechnicianDashboard,
  TechnicianSummary,
} from './reports.interface';

@Injectable()
export class ReportsService {
  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: IFixFlowStore,
  ) {}

  /**
   * Generates dashboard metrics for an authenticated Requester.
   * Scoped strictly to requests submitted by the authenticated user.
   */
  async getRequesterDashboard(user: SafeUser): Promise<RequesterDashboard> {
    const allRequests = await this.store.findAllServiceRequests();
    const myRequests = allRequests.filter((r) => r.requesterId === user.id);

    const byStatus: Record<RequestStatus, number> = {
      [RequestStatus.OPEN]: 0,
      [RequestStatus.ASSIGNED]: 0,
      [RequestStatus.IN_PROGRESS]: 0,
      [RequestStatus.RESOLVED]: 0,
      [RequestStatus.CLOSED]: 0,
      [RequestStatus.CANCELLED]: 0,
    };

    const byPriority: Record<RequestPriority, number> = {
      [RequestPriority.LOW]: 0,
      [RequestPriority.MEDIUM]: 0,
      [RequestPriority.HIGH]: 0,
    };

    let awaitingFeedback = 0;
    let feedbackSubmitted = 0;

    for (const req of myRequests) {
      if (byStatus[req.status] !== undefined) {
        byStatus[req.status]++;
      }
      if (byPriority[req.priority] !== undefined) {
        byPriority[req.priority]++;
      }

      // Check feedback on closed requests
      if (req.status === RequestStatus.CLOSED) {
        const fb = await this.store.findFeedbackByRequestId(req.id);
        if (fb) {
          feedbackSubmitted++;
        } else {
          awaitingFeedback++;
        }
      }
    }

    const open = byStatus[RequestStatus.OPEN];
    const assigned = byStatus[RequestStatus.ASSIGNED];
    const inProgress = byStatus[RequestStatus.IN_PROGRESS];
    const resolved = byStatus[RequestStatus.RESOLVED];
    const closed = byStatus[RequestStatus.CLOSED];
    const cancelled = byStatus[RequestStatus.CANCELLED];

    // Active requests: everything not terminal (not CLOSED and not CANCELLED)
    const active = open + assigned + inProgress + resolved;

    return {
      total: myRequests.length,
      open,
      assigned,
      inProgress,
      resolved,
      closed,
      cancelled,
      active,
      awaitingFeedback,
      feedbackSubmitted,
      byStatus,
      byPriority,
    };
  }

  /**
   * Generates dashboard metrics for an authenticated Technician.
   * Scoped strictly to work assigned to or resolved by the technician.
   */
  async getTechnicianDashboard(user: SafeUser): Promise<TechnicianDashboard> {
    const allRequests = await this.store.findAllServiceRequests();

    let assigned = 0;
    let inProgress = 0;
    let resolved = 0;
    let closed = 0;

    for (const req of allRequests) {
      if (req.assignedTechnicianId === user.id) {
        if (req.status === RequestStatus.ASSIGNED) assigned++;
        if (req.status === RequestStatus.IN_PROGRESS) inProgress++;
      }
      if (req.resolvedByTechnicianId === user.id) {
        if (req.status === RequestStatus.RESOLVED) resolved++;
        if (req.status === RequestStatus.CLOSED) closed++;
      }
    }

    const activeWorkload = assigned + inProgress;
    const maxCapacity = 3;
    const availableCapacity = Math.max(0, maxCapacity - activeWorkload);
    const totalCompleted = resolved + closed;

    const feedbacks = await this.store.findFeedbackByTechnicianId(user.id);
    const feedbackCount = feedbacks.length;
    const averageRating =
      feedbackCount > 0
        ? Math.round(
            (feedbacks.reduce((sum, f) => sum + f.rating, 0) / feedbackCount) *
              100,
          ) / 100
        : null;

    return {
      technicianId: user.id,
      fullName: user.fullName,
      supportedCategoryIds: user.supportedCategoryIds || [],
      assigned,
      inProgress,
      activeWorkload,
      maxCapacity,
      availableCapacity,
      resolved,
      closed,
      totalCompleted,
      feedbackCount,
      averageRating,
      byStatus: {
        ASSIGNED: assigned,
        IN_PROGRESS: inProgress,
        RESOLVED: resolved,
        CLOSED: closed,
      },
    };
  }

  /**
   * Generates system-wide dashboard metrics for a Dispatcher.
   * Aggregates request counts, category statistics, and individual technician performance.
   */
  async getDispatcherDashboard(): Promise<DispatcherDashboard> {
    const [allRequests, allCategories, allUsers, allFeedbacks] =
      await Promise.all([
        this.store.findAllServiceRequests(),
        this.store.findAllCategories(),
        this.store.findAllUsers(),
        this.store.findAllFeedback(),
      ]);

    const byStatus: Record<RequestStatus, number> = {
      [RequestStatus.OPEN]: 0,
      [RequestStatus.ASSIGNED]: 0,
      [RequestStatus.IN_PROGRESS]: 0,
      [RequestStatus.RESOLVED]: 0,
      [RequestStatus.CLOSED]: 0,
      [RequestStatus.CANCELLED]: 0,
    };

    const byPriority: Record<RequestPriority, number> = {
      [RequestPriority.LOW]: 0,
      [RequestPriority.MEDIUM]: 0,
      [RequestPriority.HIGH]: 0,
    };

    for (const req of allRequests) {
      if (byStatus[req.status] !== undefined) {
        byStatus[req.status]++;
      }
      if (byPriority[req.priority] !== undefined) {
        byPriority[req.priority]++;
      }
    }

    // Category breakdown
    const byCategory: CategorySummary[] = allCategories.map((cat) => {
      const catReqs = allRequests.filter((r) => r.categoryId === cat.id);
      const activeCount = catReqs.filter(
        (r) =>
          r.status !== RequestStatus.CLOSED &&
          r.status !== RequestStatus.CANCELLED,
      ).length;

      return {
        categoryId: cat.id,
        name: cat.name,
        total: catReqs.length,
        active: activeCount,
      };
    });

    const requestsAwaitingAssignment = byStatus[RequestStatus.OPEN];
    const activeRequests =
      byStatus[RequestStatus.OPEN] +
      byStatus[RequestStatus.ASSIGNED] +
      byStatus[RequestStatus.IN_PROGRESS] +
      byStatus[RequestStatus.RESOLVED];
    const completedRequests =
      byStatus[RequestStatus.RESOLVED] + byStatus[RequestStatus.CLOSED];

    // Technician summaries
    const technicians: TechnicianSummary[] = allUsers
      .filter((u) => u.role === UserRole.TECHNICIAN)
      .map((tech) => {
        const techFeedbacks = allFeedbacks.filter(
          (f) => f.technicianId === tech.id,
        );
        const fbCount = techFeedbacks.length;
        const avg =
          fbCount > 0
            ? Math.round(
                (techFeedbacks.reduce((s, f) => s + f.rating, 0) / fbCount) *
                  100,
              ) / 100
            : null;

        const activeJobs = allRequests.filter(
          (r) =>
            r.assignedTechnicianId === tech.id &&
            (r.status === RequestStatus.ASSIGNED ||
              r.status === RequestStatus.IN_PROGRESS),
        ).length;

        const resolvedCount = allRequests.filter(
          (r) =>
            r.resolvedByTechnicianId === tech.id &&
            r.status === RequestStatus.RESOLVED,
        ).length;

        const closedCount = allRequests.filter(
          (r) =>
            r.resolvedByTechnicianId === tech.id &&
            r.status === RequestStatus.CLOSED,
        ).length;

        return {
          id: tech.id,
          fullName: tech.fullName,
          email: tech.email,
          supportedCategoryIds: tech.supportedCategoryIds || [],
          activeWorkload: activeJobs,
          maxCapacity: 3,
          availableCapacity: Math.max(0, 3 - activeJobs),
          resolvedCount,
          closedCount,
          totalCompleted: resolvedCount + closedCount,
          feedbackCount: fbCount,
          averageRating: avg,
        };
      });

    return {
      totalRequests: allRequests.length,
      byStatus,
      byPriority,
      byCategory,
      requestsAwaitingAssignment,
      activeRequests,
      completedRequests,
      totalTechnicians: technicians.length,
      technicians,
    };
  }

  /**
   * Unified role-based dashboard endpoint for GET /api/dashboard.
   * Dispatches to the appropriate summary based on the authenticated user's role.
   */
  async getDashboard(
    user: SafeUser,
  ): Promise<RequesterDashboard | TechnicianDashboard | DispatcherDashboard> {
    switch (user.role) {
      case UserRole.REQUESTER:
        return this.getRequesterDashboard(user);
      case UserRole.TECHNICIAN:
        return this.getTechnicianDashboard(user);
      case UserRole.DISPATCHER:
        return this.getDispatcherDashboard();
      default:
        return this.getRequesterDashboard(user);
    }
  }
}
