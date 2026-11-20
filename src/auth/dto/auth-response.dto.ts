import { SafeUser } from '../../shared/models';

export interface LoginResponse {
  accessToken: string;
  user: SafeUser;
}
