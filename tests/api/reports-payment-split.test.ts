import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { buildApp } from '../../apps/api/src/app.js';

describe('reporte por medio de pago', () => {
  const apps: Awaited<ReturnType<typeof buildApp>>[] = [];
  afterEach(async () => { await Promise.all(apps.map((app) => app.close())); apps.length = 0; });

  it('separa el facturado de cada empleada en efectivo y transferencia', async () => {
    const app = buildApp();
    apps.push(app);
    await app.ready();
    const prisma = new PrismaClient();
    const when = new Date('2099-06-15T15:00:00.000Z');
    const attendanceIds = [randomUUID(), randomUUID(), randomUUID()];
    const saleId = randomUUID();
    try {
      await prisma.attendance.createMany({
        data: [
          { id: attendanceIds[0], employeeId: 'lula', clientName: 'Reporte efectivo', serviceId: 'perfilado-cejas', paymentMethod: 'cash', status: 'performed', baseAmountCents: 2200000, discountCents: 0, finalAmountCents: 2200000, commissionCents: 1540000, amountToNaniCents: 660000, createdAt: when },
          { id: attendanceIds[1], employeeId: 'lula', clientName: 'Reporte transferencia', serviceId: 'perfilado-cejas', paymentMethod: 'transfer', status: 'performed', baseAmountCents: 2450000, discountCents: 0, finalAmountCents: 2450000, commissionCents: 1715000, amountToNaniCents: 735000, createdAt: when },
          { id: attendanceIds[2], employeeId: 'lula', clientName: 'Reporte cancelada', serviceId: 'perfilado-cejas', paymentMethod: 'cash', status: 'cancelled', baseAmountCents: 0, discountCents: 0, finalAmountCents: 999, commissionCents: 0, amountToNaniCents: 0, createdAt: when }
        ]
      });
      await prisma.productSale.create({
        data: { id: saleId, sellerId: 'lula', clientName: 'Reporte producto', paymentMethod: 'cash', totalCents: 500000, profitCents: 0, employeeCommissionCents: 0, amountToNaniCents: 0, commonBoxCents: 0, status: 'completed', createdAt: when }
      });

      const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { userId: 'nani', pin: '1234' } });
      const cookie = (Array.isArray(login.headers['set-cookie']) ? login.headers['set-cookie'][0] : login.headers['set-cookie'])?.split(';')[0];
      const report = await app.inject({ method: 'GET', url: '/api/v1/admin/reports?from=2099-06-15&to=2099-06-15', headers: { cookie } });
      expect(report.statusCode).toBe(200);
      const lula = report.json().employees.find((employee: { employeeId: string }) => employee.employeeId === 'lula');
      expect(lula).toMatchObject({
        performed: 2,
        totalCents: 4650000,
        cashCents: 2200000,
        transferCents: 2450000,
        amountToNaniCents: 1395000
      });
      expect(lula.cashCents + lula.transferCents).toBe(lula.totalCents);
    } finally {
      await prisma.productSale.deleteMany({ where: { id: saleId } });
      await prisma.attendance.deleteMany({ where: { id: { in: attendanceIds } } });
      await prisma.$disconnect();
    }
  });
});
