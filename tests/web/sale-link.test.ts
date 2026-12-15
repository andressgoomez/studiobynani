import { expect, it } from 'vitest';
import { salesForAttendance, unlinkedSales } from '../../apps/web/src/sale-link';

const visits = [
  { id: 'visita-1', clientName: 'Pepa' },
  { id: 'visita-2', clientName: 'Pepa' }
];
const sales = [
  { id: 'venta-1', attendanceId: 'visita-2', clientName: 'Pepa' },
  { id: 'venta-suelta', attendanceId: null, clientName: 'Pepa' },
  { id: 'venta-fuera-de-lista', attendanceId: 'visita-que-no-esta', clientName: 'Pepa' }
];

it('cuelga el producto de esa visita y deja suelta la venta sin vínculo', () => {
  expect(salesForAttendance('visita-2', sales).map((sale) => sale.id)).toEqual(['venta-1']);
  expect(salesForAttendance('visita-1', sales)).toEqual([]);
  expect(unlinkedSales(visits.map((visit) => visit.id), sales).map((sale) => sale.id)).toEqual(['venta-suelta', 'venta-fuera-de-lista']);
});
