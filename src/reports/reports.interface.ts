// ============================================
// FixFlow - Reports & Dashboards Interfaces
// ============================================

import { RequestPriority, RequestStatus } from '../shared/enums';

export interface RequesterDashboard {
  total: number;
  open: number;
  assigned: number;
  inProgress: number;
  resolved: number;
  closed: number;
  cancelled: number;
  active: number;
  awaitingFeedback: number;
  feedbackSubmitted: number;
  byStatus: Record<RequestStatus, number>;
  byPriority: Record<RequestPriority, number>;
}

export interface TechnicianDashboard {
  technicianId: number;
  fullName: string;
  supportedCategoryIds: number[];
  assigned: number;
  inProgress: number;
  activeWorkload: number;
  maxCapacity: number;
  availableCapacity: number;
  resolved: number;
  closed: number;
  totalCompleted: number;
  feedbackCount: number;
  averageRating: number | null;
  byStatus: {
    ASSIGNED: number;
    IN_PROGRESS: number;
    RESOLVED: number;
    CLOSED: number;
  };
}

export interface TechnicianSummary {
  id: number;
  fullName: string;
  email: string;
  supportedCategoryIds: number[];
  activeWorkload: number;
  maxCapacity: number;
  availableCapacity: number;
  resolvedCount: number;
  closedCount: number;
  totalCompleted: number;
  feedbackCount: number;
  averageRating: number | null;
}

export interface CategorySummary {
  categoryId: number;
  name: string;
  total: number;
  active: number;
}

export interface DispatcherDashboard {
  totalRequests: number;
  byStatus: Record<RequestStatus, number>;
  byPriority: Record<RequestPriority, number>;
  byCategory: CategorySummary[];
  requestsAwaitingAssignment: number;
  activeRequests: number;
  completedRequests: number;
  totalTechnicians: number;
  technicians: TechnicianSummary[];
}
