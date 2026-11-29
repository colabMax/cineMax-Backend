import 'reflect-metadata';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles/roles.guard';
import { ROLES_KEY } from 'src/common/decorators/roles.decorator';
import { TicketController } from './ticket.controller';

describe('TicketController', () => {
  it('restricts ticket validation to operators, cinema admins, and super admins', () => {
    const handler = Object.getOwnPropertyDescriptor(
      TicketController.prototype,
      'validate',
    )?.value as object;

    expect(Reflect.getMetadata('__guards__', handler)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
      Role.OPERATOR,
      Role.ADMIN_CINEMA,
      Role.SUPER_ADMIN,
    ]);
  });
});
