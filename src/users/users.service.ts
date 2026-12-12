import { Inject, Injectable } from '@nestjs/common';
import { FIXFLOW_STORE, IFixFlowStore } from '../storage';
import { SafeUser, User } from '../shared/models';
import { sanitizeUser } from '../shared/utils/user.util';

@Injectable()
export class UsersService {
  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: IFixFlowStore,
  ) {}

  async findById(id: number): Promise<SafeUser | null> {
    const user = await this.store.findUserById(id);
    return user ? sanitizeUser(user) : null;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.store.findUserByEmail(email);
  }

  async findAll(): Promise<SafeUser[]> {
    return (await this.store.findAllUsers()).map(sanitizeUser);
  }

  async findByRole(role: string): Promise<SafeUser[]> {
    return (await this.store.findUsersByRole(role)).map(sanitizeUser);
  }
}
