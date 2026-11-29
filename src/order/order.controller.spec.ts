import 'reflect-metadata';
import { Role } from '@prisma/client';
jest.mock('./dto/create-order.dto', () => ({
  CreateOrderDto: class CreateOrderDto {},
}));

import { ROLES_KEY } from 'src/common/decorators/roles.decorator';
import { OrderController } from './order.controller';

describe('OrderController', () => {
  it('restricts order, order status, and checkout endpoints to clients', () => {
    const method = Object.getOwnPropertyDescriptor(
      OrderController.prototype,
      'create',
    )?.value as object;
    const readMethod = Object.getOwnPropertyDescriptor(
      OrderController.prototype,
      'findById',
    )?.value as object;
    const checkoutMethod = Object.getOwnPropertyDescriptor(
      OrderController.prototype,
      'createCheckout',
    )?.value as object;

    expect(Reflect.getMetadata(ROLES_KEY, method) as unknown).toEqual([
      Role.CLIENT,
    ]);
    expect(Reflect.getMetadata('__guards__', method) as unknown).toHaveLength(
      2,
    );
    expect(Reflect.getMetadata(ROLES_KEY, readMethod) as unknown).toEqual([
      Role.CLIENT,
    ]);
    expect(
      Reflect.getMetadata('__guards__', readMethod) as unknown,
    ).toHaveLength(2);
    expect(Reflect.getMetadata(ROLES_KEY, checkoutMethod) as unknown).toEqual([
      Role.CLIENT,
    ]);
    expect(
      Reflect.getMetadata('__guards__', checkoutMethod) as unknown,
    ).toHaveLength(2);
  });
});
