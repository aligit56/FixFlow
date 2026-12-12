import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { FIXFLOW_STORE, IFixFlowStore } from '../../storage';
import { JwtPayload, SafeUser } from '../../shared/models';
import { sanitizeUser } from '../../shared/utils/user.util';
import { getRequiredJwtSecret } from '../auth.config';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: IFixFlowStore,
    configService: ConfigService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: getRequiredJwtSecret(configService),
    });
  }

  /**
   * Passport automatically verifies token signature and expiration before calling this.
   * We verify that the user still exists in storage and return the sanitized profile.
   */
  async validate(payload: JwtPayload): Promise<SafeUser> {
    if (!payload || !payload.sub) {
      throw new UnauthorizedException('Invalid token payload');
    }

    const user = await this.store.findUserById(payload.sub);
    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }

    return sanitizeUser(user);
  }
}
