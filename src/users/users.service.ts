import { Inject, Injectable } from '@nestjs/common';
import { FIXFLOW_STORE, IFixFlowStore } from '../storage';
import { SafeUser, User } from '../shared/models';
import { sanitizeUser } from '../shared/utils/user.util';

@Injectable()
export class UsersService {
  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: IFixFlowStore,
  ) {}

  findById(id: number): SafeUser | null {
    const user = this.store.findUserById(id);
    return user ? sanitizeUser(user) : null;
  }

  findByEmail(email: string): User | null {
    return this.store.findUserByEmail(email);
  }

  findAll(): SafeUser[] {
    return this.store.findAllUsers().map(sanitizeUser);
  }

  findByRole(role: string): SafeUser[] {
    return this.store.findUsersByRole(role).map(sanitizeUser);
  }
}
