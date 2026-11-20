import {
  Category,
  ServiceRequest,
  StatusHistory,
  AssignmentRecord,
} from '../../shared/models';

export interface RequestDetailResponse extends ServiceRequest {
  category?: Category | null;
  history?: StatusHistory[];
  assignments?: AssignmentRecord[];
}

export interface PaginatedRequestsResponse {
  items: RequestDetailResponse[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
