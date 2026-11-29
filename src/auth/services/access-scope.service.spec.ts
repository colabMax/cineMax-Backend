import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { JwtPayload } from '../interfaces/jwt-payload.interface';
import { AccessScopeService } from './access-scope.service';

describe('AccessScopeService', () => {
  const service = new AccessScopeService();
  const client: JwtPayload = {
    sub: 'client-id',
    email: 'client@example.com',
    role: Role.CLIENT,
    cinemaId: null,
  };

  it('allows clients to use authenticated read scopes', () => {
    expect(service.getCinemaIdForRead(client)).toBeNull();
  });

  it('does not allow clients to use administrative write scopes', () => {
    expect(() => service.getCinemaId(client)).toThrow(ForbiddenException);
  });

  it('scopes operators and cinema admins to their assigned cinema for ticket validation', () => {
    for (const role of [Role.OPERATOR, Role.ADMIN_CINEMA]) {
      expect(
        service.getCinemaIdForTicketValidation({
          ...client,
          role,
          cinemaId: 'cinema-id',
        }),
      ).toBe('cinema-id');
    }
  });

  it('allows super administrators to validate tickets without a cinema scope', () => {
    expect(
      service.getCinemaIdForTicketValidation({
        ...client,
        role: Role.SUPER_ADMIN,
      }),
    ).toBeNull();
  });

  it('rejects staff without a cinema assignment', () => {
    expect(() =>
      service.getCinemaIdForTicketValidation({
        ...client,
        role: Role.OPERATOR,
      }),
    ).toThrow(ForbiddenException);
  });

  it('does not allow clients to validate tickets', () => {
    expect(() => service.getCinemaIdForTicketValidation(client)).toThrow(
      ForbiddenException,
    );
  });
});
