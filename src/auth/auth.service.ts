import {
  Inject,
  Injectable,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { FIXFLOW_STORE, IFixFlowStore } from '../storage';
import { UserRole } from '../shared/enums';
import { JwtPayload, SafeUser } from '../shared/models';
import { sanitizeUser } from '../shared/utils/user.util';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { LoginResponse } from './dto/auth-response.dto';

@Injectable()
export class AuthService {
  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: IFixFlowStore,
    private readonly jwtService: JwtService,
  ) {}

  /**
   * Registers a new campus user as a REQUESTER.
   * Atomically verifies uniqueness and hashes password.
   * Throws 409 Conflict if email is duplicate.
   */
  async register(dto: RegisterDto): Promise<SafeUser> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    return this.store.runInTransaction(async () => {
      const existing = await this.store.findUserByEmail(normalizedEmail);
      if (existing) {
        throw new ConflictException('Email address is already registered');
      }

      const passwordHash = await bcrypt.hash(dto.password, 10);

      const newUser = await this.store.createUser({
        fullName: dto.fullName.trim(),
        email: normalizedEmail,
        passwordHash,
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      });

      return sanitizeUser(newUser);
    });
  }

  /**
   * Authenticates user credentials and issues a signed JWT access token.
   * Throws 401 Unauthorized for incorrect email or password.
   */
  async login(dto: LoginDto): Promise<LoginResponse> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.store.findUserByEmail(normalizedEmail);

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isMatch = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    const accessToken = this.jwtService.sign(payload);

    return {
      accessToken,
      user: sanitizeUser(user),
    };
  }

  /**
   * Retrieves sanitized profile of the currently authenticated user.
   */
  async getProfile(userId: number): Promise<SafeUser> {
    const user = await this.store.findUserById(userId);
    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }
    return sanitizeUser(user);
  }
}
