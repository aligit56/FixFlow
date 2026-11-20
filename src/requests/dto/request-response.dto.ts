import {
  Category,
  ServiceRequest,
  StatusHistory,
} from '../../shared/models';

export interface RequestDetailResponse extends ServiceRequest {
  category?: Category | null;
  history?: StatusHistory[];
}

export interface PaginatedRequestsResponse {
  items: RequestDetailResponse[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
