import { expect, it } from 'vitest';
import { newCounterRequest, type CounterAttendance } from '../../apps/web/src/attendance-save';

const service: CounterAttendance = {
  clientName: 'Pepa',
  serviceIds: ['perfilado-cejas'],
  paymentMethod: 'transfer',
  status: 'performed'
};
const items = [{ productId: 'fortificador', quantity: 1 }];

it('elige el pedido de solo producto, de servicio con productos y de solo servicio', () => {
  const productOnly = newCounterRequest({
    attendance: { ...service, serviceIds: [] },
    productPaymentMethod: 'cash',
    productItems: items
  });
  expect(productOnly.url).toBe('/api/v1/product-sales');
  expect(productOnly.body).toEqual({ clientName: 'Pepa', paymentMethod: 'cash', items });
  expect(productOnly.body).not.toHaveProperty('attendanceId');

  const withProducts = newCounterRequest({
    attendance: service,
    productPaymentMethod: 'cash',
    productItems: items
  });
  expect(withProducts.url).toBe('/api/v1/attendances');
  expect(withProducts.body).toEqual({
    ...service,
    productSale: { paymentMethod: 'cash', items }
  });

  const serviceOnly = newCounterRequest({
    attendance: service,
    productPaymentMethod: 'cash',
    productItems: []
  });
  expect(serviceOnly.url).toBe('/api/v1/attendances');
  expect(serviceOnly.body).toEqual(service);
  expect(serviceOnly.body).not.toHaveProperty('productSale');
});
