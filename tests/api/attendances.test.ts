import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { calculateAttendanceAmounts } from '@studiobynani/domain';
import { buildApp } from '../../apps/api/src/app.js';

describe('atenciones', () => {
  const apps: Awaited<ReturnType<typeof buildApp>>[] = [];
  const ensuredLinks: { userId: string; serviceId: string }[] = [];
  afterEach(async () => { await Promise.all(apps.map((app) => app.close())); apps.length = 0; });

  beforeAll(async () => {
    for (const [userId, serviceId] of [['lula', 'perfilado-cejas'], ['lula', 'combo-ideal'], ['lula', 'combo-perfecto-x3'], ['nani', 'maquillaje-social']] as const) {
      const prisma = new PrismaClient();
      try {
        const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { services: { select: { id: true } } } });
        if (user.services.some((service) => service.id === serviceId)) continue;
        await prisma.user.update({ where: { id: userId }, data: { services: { connect: { id: serviceId } } } });
        ensuredLinks.push({ userId, serviceId });
      } finally {
        await prisma.$disconnect();
      }
    }
  });

  afterAll(async () => {
    const prisma = new PrismaClient();
    try {
      for (const link of ensuredLinks) {
        const user = await prisma.user.findUnique({ where: { id: link.userId }, include: { services: { where: { id: link.serviceId }, select: { id: true } } } });
        if (!user?.services.length) continue;
        await prisma.user.update({ where: { id: link.userId }, data: { services: { disconnect: { id: link.serviceId } } } });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  async function authenticated(userId = 'lula') {
    const app = buildApp(); apps.push(app); await app.ready();
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { userId, pin: '1234' } });
    const header = Array.isArray(login.headers['set-cookie']) ? login.headers['set-cookie'][0] : login.headers['set-cookie'];
    return { app, cookie: header?.split(';')[0] };
  }

  it('devuelve solo servicios habilitados para la sesión', async () => {
    const { app, cookie } = await authenticated('ledis');
    const response = await app.inject({ method: 'GET', url: '/api/v1/attendances/services', headers: { cookie } });
    expect(response.statusCode).toBe(200);
    expect(response.json().services.every((service: { id: string }) => service.id === 'sena' || service.id.startsWith('limpieza-') || service.id.startsWith('peeling-') || service.id.startsWith('dermapen-') || service.id === 'hydra-lips' || service.id === 'recuperacion-capilar' || service.id === 'experiencia-skincare')).toBe(true);
    expect(response.json().services).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'sena', name: 'Seña' })]));
  });

  it('cotiza transferencia y efectivo con las reglas financieras del servidor', async () => {
    const { app, cookie } = await authenticated('lula');
    const transfer = await app.inject({
      method: 'POST', url: '/api/v1/attendances/quote', headers: { cookie },
      payload: { serviceId: 'perfilado-cejas', paymentMethod: 'transfer' }
    });
    expect(transfer.statusCode).toBe(200);
    expect(transfer.json().quote).toMatchObject({
      baseAmountCents: 2450000, discountCents: 0, finalAmountCents: 2450000,
      commissionCents: 1715000, amountToNaniCents: 735000
    });

    const cash = await app.inject({
      method: 'POST', url: '/api/v1/attendances/quote', headers: { cookie },
      payload: { serviceId: 'perfilado-cejas', paymentMethod: 'cash' }
    });
    expect(cash.statusCode).toBe(200);
    expect(cash.json().quote).toMatchObject({
      discountCents: 250000, finalAmountCents: 2200000, commissionCents: 1540000, amountToNaniCents: 660000
    });
    expect(calculateAttendanceAmounts('lola', { id: 'perfilado-cejas', name: 'Perfilado', baseAmountCents: 2450000 }, 'cash', 'performed')).toMatchObject({
      discountCents: 250000, finalAmountCents: 2200000, commissionCents: 1320000, amountToNaniCents: 880000
    });
    for (const [id, name, base, cashFinal] of [
      ['laminado-cejas', 'Laminado', 2_450_000, 2_200_000],
      ['lash-lifting', 'Lash', 3_800_000, 3_400_000],
      ['perfi-tinte', 'Perfi', 3_400_000, 3_100_000],
      ['combo-laminado-lifting', 'Combo laminado', 4_650_000, 4_200_000],
      ['combo-full-cejas', 'Full', 4_250_000, 3_800_000]
    ] as const) {
      const commissionCents = Math.round(cashFinal * 0.7);
      expect(calculateAttendanceAmounts('lula', { id, name, baseAmountCents: base }, 'transfer', 'performed')).toMatchObject({
        discountCents: 0, finalAmountCents: base
      });
      expect(calculateAttendanceAmounts('lula', { id, name, baseAmountCents: base }, 'cash', 'performed')).toMatchObject({
        discountCents: base - cashFinal, finalAmountCents: cashFinal, commissionCents, amountToNaniCents: cashFinal - commissionCents
      });
      expect(calculateAttendanceAmounts('ledis', { id, name, baseAmountCents: base }, 'cash', 'performed')).toMatchObject({
        discountCents: 0, finalAmountCents: base
      });
      expect(calculateAttendanceAmounts('lula', { id, name, baseAmountCents: cashFinal - 100_000 }, 'cash', 'performed')).toMatchObject({
        discountCents: 0, finalAmountCents: cashFinal - 100_000
      });
      expect(calculateAttendanceAmounts('lula', { id, name, baseAmountCents: cashFinal + 1_000_000 }, 'cash', 'performed')).toMatchObject({
        discountCents: 1_000_000, finalAmountCents: cashFinal
      });
    }

    const comboTransfer = await app.inject({
      method: 'POST', url: '/api/v1/attendances/quote', headers: { cookie },
      payload: { serviceId: 'combo-ideal', paymentMethod: 'transfer' }
    });
    expect(comboTransfer.statusCode).toBe(200);
    expect(comboTransfer.json().quote).toMatchObject({
      baseAmountCents: 5100000, discountCents: 0, finalAmountCents: 5100000
    });
    const comboCash = await app.inject({
      method: 'POST', url: '/api/v1/attendances/quote', headers: { cookie },
      payload: { serviceId: 'combo-ideal', paymentMethod: 'cash' }
    });
    expect(comboCash.statusCode).toBe(200);
    expect(comboCash.json().quote).toMatchObject({
      discountCents: 500000, finalAmountCents: 4600000, commissionCents: 3220000, amountToNaniCents: 1380000
    });
    expect(calculateAttendanceAmounts('lola', { id: 'combo-ideal', name: 'Combo Ideal', baseAmountCents: 5100000 }, 'cash', 'performed')).toMatchObject({
      discountCents: 500000, finalAmountCents: 4600000, commissionCents: 2760000, amountToNaniCents: 1840000
    });
    expect(calculateAttendanceAmounts('nani', { id: 'combo-ideal', name: 'Combo Ideal', baseAmountCents: 5100000 }, 'cash', 'performed')).toMatchObject({
      discountCents: 500000, finalAmountCents: 4600000, commissionCents: 4600000, amountToNaniCents: 0
    });
    expect(calculateAttendanceAmounts('ledis', { id: 'combo-ideal', name: 'Combo Ideal', baseAmountCents: 5100000 }, 'cash', 'performed')).toMatchObject({
      discountCents: 0, finalAmountCents: 5100000
    });
    expect(calculateAttendanceAmounts('lula', { id: 'combo-ideal', name: 'Combo Ideal', baseAmountCents: 4000000 }, 'cash', 'performed')).toMatchObject({
      discountCents: 0, finalAmountCents: 4000000
    });
    expect(calculateAttendanceAmounts('lula', { id: 'combo-ideal', name: 'Combo Ideal', baseAmountCents: 6000000 }, 'cash', 'performed')).toMatchObject({
      discountCents: 1400000, finalAmountCents: 4600000
    });

    const perfectoTransfer = await app.inject({
      method: 'POST', url: '/api/v1/attendances/quote', headers: { cookie },
      payload: { serviceId: 'combo-perfecto-x3', paymentMethod: 'transfer' }
    });
    expect(perfectoTransfer.statusCode).toBe(200);
    expect(perfectoTransfer.json().quote).toMatchObject({
      baseAmountCents: 6100000, discountCents: 0, finalAmountCents: 6100000,
      commissionCents: 4270000, amountToNaniCents: 1830000
    });
    const perfectoCash = await app.inject({
      method: 'POST', url: '/api/v1/attendances/quote', headers: { cookie },
      payload: { serviceId: 'combo-perfecto-x3', paymentMethod: 'cash' }
    });
    expect(perfectoCash.statusCode).toBe(200);
    expect(perfectoCash.json().quote).toMatchObject({
      discountCents: 600000, finalAmountCents: 5500000, commissionCents: 3850000, amountToNaniCents: 1650000
    });
    expect(calculateAttendanceAmounts('lola', { id: 'combo-perfecto-x3', name: 'Combo Perfecto', baseAmountCents: 6100000 }, 'cash', 'performed')).toMatchObject({
      discountCents: 600000, finalAmountCents: 5500000, commissionCents: 3300000, amountToNaniCents: 2200000
    });
    expect(calculateAttendanceAmounts('nani', { id: 'combo-perfecto-x3', name: 'Combo Perfecto', baseAmountCents: 6100000 }, 'cash', 'performed')).toMatchObject({
      discountCents: 600000, finalAmountCents: 5500000, commissionCents: 5500000, amountToNaniCents: 0
    });
    expect(calculateAttendanceAmounts('ledis', { id: 'combo-perfecto-x3', name: 'Combo Perfecto', baseAmountCents: 6100000 }, 'cash', 'performed')).toMatchObject({
      discountCents: 0, finalAmountCents: 6100000, commissionCents: 4270000, amountToNaniCents: 1830000
    });
    expect(calculateAttendanceAmounts('lula', { id: 'combo-perfecto-x3', name: 'Combo Perfecto', baseAmountCents: 4500000 }, 'cash', 'performed')).toMatchObject({
      discountCents: 0, finalAmountCents: 4500000
    });
    expect(calculateAttendanceAmounts('lula', { id: 'combo-perfecto-x3', name: 'Combo Perfecto', baseAmountCents: 5500000 }, 'cash', 'performed')).toMatchObject({
      discountCents: 0, finalAmountCents: 5500000, commissionCents: 3850000, amountToNaniCents: 1650000
    });
    expect(calculateAttendanceAmounts('lula', { id: 'combo-perfecto-x3', name: 'Combo Perfecto', baseAmountCents: 7000000 }, 'cash', 'performed')).toMatchObject({
      discountCents: 1500000, finalAmountCents: 5500000, commissionCents: 3850000, amountToNaniCents: 1650000
    });
  });

  it('no descuenta maquillaje en la cotización y rechaza servicio ajeno', async () => {
    const { app, cookie } = await authenticated('nani');
    const makeup = await app.inject({
      method: 'POST', url: '/api/v1/attendances/quote', headers: { cookie },
      payload: { serviceId: 'maquillaje-social', paymentMethod: 'cash' }
    });
    expect(makeup.statusCode).toBe(200);
    expect(makeup.json().quote).toMatchObject({ discountCents: 0, finalAmountCents: 10000000 });

    const invalid = await app.inject({
      method: 'POST', url: '/api/v1/attendances/quote', headers: { cookie },
      payload: { serviceId: 'limpieza-extracciones', paymentMethod: 'transfer' }
    });
    expect(invalid.statusCode).toBe(400);
  });

  it('crea una atención usando la identidad de la sesión y calcula importes', async () => {
    const { app, cookie } = await authenticated();
    const response = await app.inject({
      method: 'POST', url: '/api/v1/attendances', headers: { cookie },
      payload: {
        clientName: '  Ana Pérez  ', serviceId: 'perfilado-cejas', paymentMethod: 'cash', employeeId: 'lola',
        baseAmountCents: 1, discountCents: 1, finalAmountCents: 1, commissionCents: 1, amountToNaniCents: 1
      }
    });
    expect(response.statusCode).toBe(201);
    expect(response.json().attendance).toMatchObject({
      employeeId: 'lula', clientName: 'Ana Pérez', baseAmountCents: 2450000,
      discountCents: 250000, finalAmountCents: 2200000, commissionCents: 1540000, amountToNaniCents: 660000
    });
  });

  it('no descuenta maquillaje ni servicios de LEDIS en efectivo', async () => {
    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient();
    const nani = await authenticated('nani');
    const listed = await nani.app.inject({ method: 'GET', url: '/api/v1/admin/service-assignments', headers: { cookie: nani.cookie } });
    const originalServiceIds = listed.json().assignments.find((assignment: { employeeId: string }) => assignment.employeeId === 'ledis').serviceIds;
    const serviceId = 'limpieza-extracciones';
    expect((await nani.app.inject({
      method: 'PATCH', url: '/api/v1/admin/service-assignments/ledis', headers: { cookie: nani.cookie },
      payload: { serviceIds: [...new Set([...originalServiceIds, serviceId])] }
    })).statusCode).toBe(200);

    const createdAttendanceIds: string[] = [];
    let restoreStatus = 0;
    try {
      await prisma.user.update({ where: { id: 'nani' }, data: { services: { connect: { id: 'maquillaje-social' } } } });
      const makeup = await nani.app.inject({
        method: 'POST', url: '/api/v1/attendances', headers: { cookie: nani.cookie },
        payload: { clientName: 'Ana Pérez', serviceId: 'maquillaje-social', paymentMethod: 'cash' }
      });
      createdAttendanceIds.push(makeup.json().attendance.id);
      expect(makeup.json().attendance).toMatchObject({ discountCents: 0, finalAmountCents: 10000000, commissionCents: 10000000, amountToNaniCents: 0 });

      const ledis = await authenticated('ledis');
      const facial = await ledis.app.inject({
        method: 'POST', url: '/api/v1/attendances', headers: { cookie: ledis.cookie },
        payload: { clientName: 'Ana Pérez', serviceId, paymentMethod: 'cash' }
      });
      createdAttendanceIds.push(facial.json().attendance.id);
      expect(facial.json().attendance).toMatchObject({ discountCents: 0, finalAmountCents: 4000000, commissionCents: 2800000, amountToNaniCents: 1200000 });
    } finally {
      try {
        restoreStatus = (await nani.app.inject({
          method: 'PATCH', url: '/api/v1/admin/service-assignments/ledis', headers: { cookie: nani.cookie },
          payload: { serviceIds: originalServiceIds }
        })).statusCode;
      } finally {
        await prisma.user.update({ where: { id: 'nani' }, data: { services: { disconnect: { id: 'maquillaje-social' } } } });
        if (createdAttendanceIds.length) await prisma.attendance.deleteMany({ where: { id: { in: createdAttendanceIds } } });
        await prisma.$disconnect();
      }
      expect(restoreStatus).toBe(200);
    }
  });

  it('registra canceladas y ausentes sin importes y rechaza estados inválidos', async () => {
    const { app, cookie } = await authenticated('lula');
    const before = await app.inject({ method: 'GET', url: '/api/v1/attendances/recent', headers: { cookie } });
    expect(before.statusCode).toBe(200);
    for (const [status, clientName] of [['cancelled', 'Cliente cancelada'], ['absent', 'Cliente ausente']] as const) {
      const response = await app.inject({
        method: 'POST', url: '/api/v1/attendances', headers: { cookie },
        payload: { clientName, serviceId: 'perfilado-cejas', paymentMethod: 'cash', status }
      });
      expect(response.statusCode).toBe(201);
      expect(response.json().attendance).toMatchObject({
        clientName, status, baseAmountCents: 0, discountCents: 0, finalAmountCents: 0,
        commissionCents: 0, amountToNaniCents: 0
      });
    }
    const recent = await app.inject({ method: 'GET', url: '/api/v1/attendances/recent', headers: { cookie } });
    expect(recent.json().attendances.slice(0, 2)).toEqual(expect.arrayContaining([
      expect.objectContaining({ clientName: 'Cliente cancelada', status: 'cancelled', finalAmountCents: 0 }),
      expect.objectContaining({ clientName: 'Cliente ausente', status: 'absent', finalAmountCents: 0 })
    ]));

    const invalid = await app.inject({
      method: 'POST', url: '/api/v1/attendances', headers: { cookie },
      payload: { clientName: 'Cliente inválida', serviceId: 'perfilado-cejas', paymentMethod: 'cash', status: 'unknown' }
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json().error.fields.status).toBeTruthy();
    const after = await app.inject({ method: 'GET', url: '/api/v1/attendances/recent', headers: { cookie } });
    expect(after.json().attendances.some((attendance: { clientName: string }) => attendance.clientName === 'Cliente inválida')).toBe(false);
  });

  it('rechaza datos faltantes, servicio ajeno y peticiones sin sesión', async () => {
    const { app, cookie } = await authenticated();
    expect((await app.inject({ method: 'POST', url: '/api/v1/attendances', headers: { cookie }, payload: {} })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/v1/attendances', headers: { cookie }, payload: { clientName: 'Ana', serviceId: 'limpieza-extracciones', paymentMethod: 'transfer' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/v1/attendances/quote', payload: { serviceId: 'perfilado-cejas', paymentMethod: 'transfer' } })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/api/v1/attendances/recent' })).statusCode).toBe(401);
  });

  it('lee una atención persistida después de recrear la instancia de la API', async () => {
    const first = await authenticated('lula');
    const created = await first.app.inject({
      method: 'POST',
      url: '/api/v1/attendances',
      headers: { cookie: first.cookie },
      payload: { clientName: 'Persistencia SQLite', serviceId: 'perfilado-cejas', paymentMethod: 'transfer' }
    });
    expect(created.statusCode).toBe(201);
    const createdAttendance = created.json().attendance;
    await first.app.close();
    apps.splice(apps.indexOf(first.app), 1);

    const second = await authenticated('lula');
    const recent = await second.app.inject({
      method: 'GET',
      url: '/api/v1/attendances/recent',
      headers: { cookie: second.cookie }
    });
    expect(recent.statusCode).toBe(200);
    expect(recent.json().attendances).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: createdAttendance.id, clientName: 'Persistencia SQLite' })
    ]));
  });

  it('al mirar el día de una empleada devuelve todas sus clientas, no las de quien consulta', async () => {
    const lula = await authenticated('lula');
    const nani = await authenticated('nani');
    const prisma = new PrismaClient();
    const createdIds: string[] = [];
    try {
      const created = await lula.app.inject({
        method: 'POST', url: '/api/v1/attendances', headers: { cookie: lula.cookie },
        payload: { clientName: 'Clienta del día de Lula', serviceId: 'perfilado-cejas', paymentMethod: 'transfer' }
      });
      expect(created.statusCode).toBe(201);
      const attendanceId = created.json().attendance.id as string;
      createdIds.push(attendanceId);
      const base = await prisma.attendance.findUniqueOrThrow({ where: { id: attendanceId } });
      const extraIds = Array.from({ length: 20 }, (_, index) => `lula-dia-2020-${index}-${attendanceId.slice(0, 8)}`);
      await prisma.attendance.createMany({
        data: extraIds.map((id, index) => ({
          id,
          employeeId: 'lula',
          clientName: `Clienta ${index + 2} del día de Lula`,
          serviceId: base.serviceId,
          serviceIdsJson: base.serviceIdsJson,
          paymentMethod: base.paymentMethod,
          status: base.status,
          baseAmountCents: base.baseAmountCents,
          discountCents: base.discountCents,
          finalAmountCents: base.finalAmountCents,
          commissionCents: base.commissionCents,
          amountToNaniCents: base.amountToNaniCents,
          createdAt: new Date('2020-06-15T15:00:00.000Z')
        }))
      });
      createdIds.push(...extraIds);
      await prisma.attendance.update({ where: { id: attendanceId }, data: { createdAt: new Date('2020-06-15T15:00:00.000Z') } });

      const day = await nani.app.inject({
        method: 'GET', url: '/api/v1/attendances/recent?date=2020-06-15&employeeId=lula', headers: { cookie: nani.cookie }
      });
      expect(day.statusCode).toBe(200);
      const returnedIds = new Set(day.json().attendances.map((attendance: { id: string }) => attendance.id));
      expect(createdIds.every((id) => returnedIds.has(id))).toBe(true);
      expect(day.json().attendances.every((attendance: { employeeId: string }) => attendance.employeeId === 'lula')).toBe(true);

      const otherDay = await nani.app.inject({
        method: 'GET', url: '/api/v1/attendances/recent?date=2020-06-16&employeeId=lula', headers: { cookie: nani.cookie }
      });
      expect(otherDay.json().attendances.some((attendance: { id: string }) => attendance.id === attendanceId)).toBe(false);

      const forbidden = await lula.app.inject({
        method: 'GET', url: '/api/v1/attendances/recent?date=2020-06-15&employeeId=nani', headers: { cookie: lula.cookie }
      });
      expect(forbidden.statusCode).toBe(403);
    } finally {
      if (createdIds.length) await prisma.attendance.deleteMany({ where: { id: { in: createdIds } } });
      await prisma.$disconnect();
    }
  });

  it('permite editar una atención propia reciente y recalcula sus importes', async () => {
    const { app, cookie } = await authenticated('lula');
    const created = await app.inject({
      method: 'POST', url: '/api/v1/attendances', headers: { cookie },
      payload: { clientName: 'Cliente original', serviceId: 'perfilado-cejas', paymentMethod: 'transfer' }
    });
    const id = created.json().attendance.id;
    const detail = await app.inject({ method: 'GET', url: `/api/v1/attendances/${id}`, headers: { cookie } });
    expect(detail.statusCode).toBe(200);
    expect(detail.json()).toMatchObject({ canEdit: true, attendance: { id, clientName: 'Cliente original' } });

    const updated = await app.inject({
      method: 'PATCH', url: `/api/v1/attendances/${id}`, headers: { cookie },
      payload: { clientName: 'Cliente corregida', serviceId: 'perfilado-cejas', paymentMethod: 'cash', status: 'cancelled', finalAmountCents: 1 }
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json().attendance).toMatchObject({
      clientName: 'Cliente corregida', status: 'cancelled', baseAmountCents: 0, discountCents: 0, finalAmountCents: 0,
      commissionCents: 0, amountToNaniCents: 0
    });
    expect(updated.json().attendance.updatedAt).toBeTruthy();

    const invalid = await app.inject({
      method: 'PATCH', url: `/api/v1/attendances/${id}`, headers: { cookie },
      payload: { clientName: 'No debe cambiar', serviceId: 'perfilado-cejas', paymentMethod: 'cash', status: 'unknown' }
    });
    expect(invalid.statusCode).toBe(400);
    const unchanged = await app.inject({ method: 'GET', url: `/api/v1/attendances/${id}`, headers: { cookie } });
    expect(unchanged.json().attendance).toMatchObject({ clientName: 'Cliente corregida', status: 'cancelled', finalAmountCents: 0 });
  });

  it('rechaza una edición inválida sin modificar la atención', async () => {
    const { app, cookie } = await authenticated('lula');
    const created = await app.inject({
      method: 'POST', url: '/api/v1/attendances', headers: { cookie },
      payload: { clientName: 'Cliente protegida', serviceId: 'perfilado-cejas', paymentMethod: 'transfer' }
    });
    const id = created.json().attendance.id;

    const invalid = await app.inject({
      method: 'PATCH', url: `/api/v1/attendances/${id}`, headers: { cookie },
      payload: { clientName: '', serviceId: 'servicio-inexistente', paymentMethod: 'cash' }
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json().error.fields).toMatchObject({
      clientName: expect.any(String)
    });

    const unchanged = await app.inject({ method: 'GET', url: `/api/v1/attendances/${id}`, headers: { cookie } });
    expect(unchanged.json().attendance).toMatchObject({
      clientName: 'Cliente protegida',
      finalAmountCents: 2450000
    });
  });

  it('rechaza editar una atención vencida o ajena y nunca la elimina', async () => {
    const owner = await authenticated('lula');
    const created = await owner.app.inject({
      method: 'POST', url: '/api/v1/attendances', headers: { cookie: owner.cookie },
      payload: { clientName: 'Atención vencida', serviceId: 'perfilado-cejas', paymentMethod: 'transfer' }
    });
    const id = created.json().attendance.id;
    const prisma = new PrismaClient();
    await prisma.attendance.update({ where: { id }, data: { createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000) } });
    await prisma.$disconnect();

    const expired = await owner.app.inject({
      method: 'PATCH', url: `/api/v1/attendances/${id}`, headers: { cookie: owner.cookie },
      payload: { clientName: 'No debe cambiar', serviceId: 'perfilado-cejas', paymentMethod: 'cash' }
    });
    expect(expired.statusCode).toBe(403);

    const other = await authenticated('lola');
    expect((await other.app.inject({ method: 'GET', url: `/api/v1/attendances/${id}`, headers: { cookie: other.cookie } })).statusCode).toBe(404);
    expect((await other.app.inject({
      method: 'PATCH', url: `/api/v1/attendances/${id}`, headers: { cookie: other.cookie },
      payload: { clientName: 'No debe cambiar', serviceId: 'perfilado-cejas', paymentMethod: 'cash' }
    })).statusCode).toBe(404);
    expect((await owner.app.inject({ method: 'DELETE', url: `/api/v1/attendances/${id}`, headers: { cookie: owner.cookie } })).statusCode).toBe(405);
  });

  it('permite a NANI administrar el catálogo sin alterar importes históricos', async () => {
    const nani = await authenticated('nani');
    const employee = await authenticated('lula');
    const denied = await employee.app.inject({
      method: 'GET', url: '/api/v1/admin/services', headers: { cookie: employee.cookie }
    });
    expect(denied.statusCode).toBe(403);
    const invalid = await nani.app.inject({
      method: 'POST', url: '/api/v1/admin/services', headers: { cookie: nani.cookie },
      payload: { name: '', category: 'Pruebas', baseAmountCents: 0, durationMinutes: 0 }
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json().error.fields).toMatchObject({
      name: expect.any(String), baseAmountCents: expect.any(String), durationMinutes: expect.any(String)
    });

    const created = await nani.app.inject({
      method: 'POST', url: '/api/v1/admin/services', headers: { cookie: nani.cookie },
      payload: { name: 'Servicio catálogo test', category: 'Pruebas', baseAmountCents: 12345, durationMinutes: 40 }
    });
    expect(created.statusCode).toBe(201);
    expect(created.json().service).toMatchObject({
      name: 'Servicio catálogo test', category: 'Pruebas', baseAmountCents: 12345, durationMinutes: 40, active: true
    });
    const serviceId = created.json().service.id;

    const attendance = await employee.app.inject({
      method: 'POST', url: '/api/v1/attendances', headers: { cookie: employee.cookie },
      payload: { clientName: 'Histórica catálogo', serviceId, paymentMethod: 'transfer' }
    });
    expect(attendance.statusCode).toBe(201);
    expect(attendance.json().attendance).toMatchObject({ baseAmountCents: 12345, finalAmountCents: 12345 });

    const updated = await nani.app.inject({
      method: 'PATCH', url: `/api/v1/admin/services/${serviceId}`, headers: { cookie: nani.cookie },
      payload: { baseAmountCents: 99999, category: 'Actualizada' }
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json().service).toMatchObject({ baseAmountCents: 99999, category: 'Actualizada' });

    const recent = await employee.app.inject({
      method: 'GET', url: '/api/v1/attendances/recent', headers: { cookie: employee.cookie }
    });
    expect(recent.json().attendances).toEqual(expect.arrayContaining([
      expect.objectContaining({ clientName: 'Histórica catálogo', baseAmountCents: 12345, finalAmountCents: 12345 })
    ]));

    const disabled = await nani.app.inject({
      method: 'PATCH', url: `/api/v1/admin/services/${serviceId}`, headers: { cookie: nani.cookie },
      payload: { active: false }
    });
    expect(disabled.statusCode).toBe(200);
    const unavailable = await employee.app.inject({
      method: 'POST', url: '/api/v1/attendances/quote', headers: { cookie: employee.cookie },
      payload: { serviceId, paymentMethod: 'transfer' }
    });
    expect(unavailable.statusCode).toBe(400);
  });

  it('permite a NANI persistir habilitaciones y las valida en el servidor', async () => {
    const nani = await authenticated('nani');
    const employee = await authenticated('lola');
    const listed = await nani.app.inject({
      method: 'GET', url: '/api/v1/admin/service-assignments', headers: { cookie: nani.cookie }
    });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().employees).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'lola', role: 'EMPLOYEE' })]));
    const originalServiceIds = listed.json().assignments.find((assignment: { employeeId: string }) => assignment.employeeId === 'lola').serviceIds;
    const serviceId = 'limpieza-extracciones';

    const denied = await employee.app.inject({
      method: 'PATCH', url: '/api/v1/admin/service-assignments/lola', headers: { cookie: employee.cookie },
      payload: { serviceIds: [serviceId] }
    });
    expect(denied.statusCode).toBe(403);

    const assigned = await nani.app.inject({
      method: 'PATCH', url: '/api/v1/admin/service-assignments/lola', headers: { cookie: nani.cookie },
      payload: { serviceIds: [serviceId] }
    });
    expect(assigned.statusCode).toBe(200);
    expect(assigned.json()).toEqual({ employeeId: 'lola', serviceIds: [serviceId] });
    expect((await employee.app.inject({ method: 'GET', url: '/api/v1/attendances/services', headers: { cookie: employee.cookie } })).json().services)
      .toEqual(expect.arrayContaining([expect.objectContaining({ id: serviceId })]));

    const unassigned = await nani.app.inject({
      method: 'PATCH', url: '/api/v1/admin/service-assignments/lola', headers: { cookie: nani.cookie },
      payload: { serviceIds: originalServiceIds }
    });
    expect(unassigned.statusCode).toBe(200);
    const rejected = await employee.app.inject({
      method: 'POST', url: '/api/v1/attendances', headers: { cookie: employee.cookie },
      payload: { clientName: 'Servicio no habilitado', serviceId, paymentMethod: 'transfer' }
    });
    expect(rejected.statusCode).toBe(400);
  });

  async function catalogServices(session: Awaited<ReturnType<typeof authenticated>>) {
    const response = await session.app.inject({ method: 'GET', url: '/api/v1/admin/services', headers: { cookie: session.cookie } });
    expect(response.statusCode).toBe(200);
    return response.json().services as Array<{ id: string; active: boolean; name: string }>;
  }

  async function selectorIds(session: Awaited<ReturnType<typeof authenticated>>) {
    const response = await session.app.inject({ method: 'GET', url: '/api/v1/attendances/services', headers: { cookie: session.cookie } });
    expect(response.statusCode).toBe(200);
    return (response.json().services as Array<{ id: string }>).map((service) => service.id);
  }

  async function saveOrder(session: Awaited<ReturnType<typeof authenticated>>, serviceIds: string[]) {
    return session.app.inject({
      method: 'PUT', url: '/api/v1/admin/services/order', headers: { cookie: session.cookie },
      payload: { serviceIds }
    });
  }

  async function deleteService(id: string) {
    const prisma = new PrismaClient();
    try { await prisma.service.delete({ where: { id } }); }
    finally { await prisma.$disconnect(); }
  }

  it('guarda el orden de los activos y lo repite en catálogo, selector y servicios por empleada', async () => {
    const nani = await authenticated('nani');
    const before = await catalogServices(nani);
    const activeIds = before.filter((service) => service.active).map((service) => service.id);
    const inactiveIds = before.filter((service) => !service.active).map((service) => service.id);
    const enabledBefore = await selectorIds(nani);
    expect(activeIds.length).toBeGreaterThan(1);
    const reordered = [...activeIds].reverse();
    try {
      const saved = await saveOrder(nani, reordered);
      expect(saved.statusCode).toBe(200);
      const catalog = await catalogServices(nani);
      expect(catalog.filter((service) => service.active).map((service) => service.id)).toEqual(reordered);
      expect(catalog.filter((service) => !service.active).map((service) => service.id)).toEqual(inactiveIds);
      expect(await selectorIds(nani)).toEqual(reordered.filter((id) => enabledBefore.includes(id)));
      const assignments = await nani.app.inject({ method: 'GET', url: '/api/v1/admin/service-assignments', headers: { cookie: nani.cookie } });
      expect(assignments.statusCode).toBe(200);
      expect((assignments.json().services as Array<{ id: string; active: boolean }>).filter((service) => service.active).map((service) => service.id)).toEqual(reordered);
    } finally {
      expect((await saveOrder(nani, activeIds)).statusCode).toBe(200);
    }
  });

  it('conserva el orden relativo en el selector de una empleada con solo algunos servicios', async () => {
    const nani = await authenticated('nani');
    const employee = await authenticated('lola');
    const before = await catalogServices(nani);
    const activeIds = before.filter((service) => service.active).map((service) => service.id);
    expect(activeIds.length).toBeGreaterThan(2);
    const listed = await nani.app.inject({ method: 'GET', url: '/api/v1/admin/service-assignments', headers: { cookie: nani.cookie } });
    const originalServiceIds = listed.json().assignments.find((assignment: { employeeId: string }) => assignment.employeeId === 'lola').serviceIds as string[];
    const kept = [activeIds[0], activeIds[2]];
    const reordered = [...activeIds];
    const moved = reordered.splice(reordered.indexOf(activeIds[2]), 1)[0];
    reordered.splice(reordered.indexOf(activeIds[0]), 0, moved);
    try {
      expect((await nani.app.inject({
        method: 'PATCH', url: '/api/v1/admin/service-assignments/lola', headers: { cookie: nani.cookie },
        payload: { serviceIds: kept }
      })).statusCode).toBe(200);
      expect(await selectorIds(employee)).toEqual(kept);
      expect((await saveOrder(nani, reordered)).statusCode).toBe(200);
      const selector = await selectorIds(employee);
      expect(selector).toEqual([activeIds[2], activeIds[0]]);
      expect(selector).not.toContain(activeIds[1]);
      for (const service of before.filter((item) => !item.active)) expect(selector).not.toContain(service.id);
    } finally {
      const restored = await saveOrder(nani, activeIds);
      const assignments = await nani.app.inject({
        method: 'PATCH', url: '/api/v1/admin/service-assignments/lola', headers: { cookie: nani.cookie },
        payload: { serviceIds: originalServiceIds }
      });
      expect(restored.statusCode).toBe(200);
      expect(assignments.statusCode).toBe(200);
    }
  });

  it('rechaza una lista incompleta, duplicada o con un id desconocido y no cambia el orden', async () => {
    const nani = await authenticated('nani');
    const catalog = await catalogServices(nani);
    const before = catalog.map((service) => service.id);
    const activeIds = catalog.filter((service) => service.active).map((service) => service.id);
    const inactiveId = catalog.find((service) => !service.active)?.id;
    const message = 'Indicá cada servicio activo una sola vez, sin repetidos ni ids desconocidos.';
    const attempts = [
      [...activeIds, 'servicio-que-no-existe'],
      activeIds.slice(1),
      [...activeIds, activeIds[0]],
      ...(inactiveId ? [[...activeIds, inactiveId]] : [])
    ];
    try {
      for (const serviceIds of attempts) {
        const rejected = await saveOrder(nani, serviceIds);
        expect(rejected.statusCode).toBe(400);
        expect(rejected.json().error.message).toBe(message);
        expect((await catalogServices(nani)).map((service) => service.id)).toEqual(before);
      }
      const notAList = await nani.app.inject({
        method: 'PUT', url: '/api/v1/admin/services/order', headers: { cookie: nani.cookie },
        payload: { serviceIds: 'perfilado-cejas' }
      });
      expect(notAList.statusCode).toBe(400);
      expect(notAList.json().error.message).toBe(message);
      expect((await catalogServices(nani)).map((service) => service.id)).toEqual(before);
    } finally {
      expect((await saveOrder(nani, activeIds)).statusCode).toBe(200);
    }
  });

  it('no deja que una empleada guarde el orden', async () => {
    const nani = await authenticated('nani');
    const employee = await authenticated('lula');
    const before = (await catalogServices(nani)).map((service) => service.id);
    const activeIds = (await catalogServices(nani)).filter((service) => service.active).map((service) => service.id);
    const denied = await employee.app.inject({
      method: 'PUT', url: '/api/v1/admin/services/order', headers: { cookie: employee.cookie },
      payload: { serviceIds: [...activeIds].reverse() }
    });
    expect(denied.statusCode).toBe(403);
    expect((await catalogServices(nani)).map((service) => service.id)).toEqual(before);
  });

  it('ubica un servicio nuevo al final de los activos y no lo mueve al editar nombre, precio o duración', async () => {
    const nani = await authenticated('nani');
    const created = await nani.app.inject({
      method: 'POST', url: '/api/v1/admin/services', headers: { cookie: nani.cookie },
      payload: { name: 'Orden servicio nuevo', category: 'Pruebas', baseAmountCents: 1500, durationMinutes: 15 }
    });
    expect(created.statusCode).toBe(201);
    const serviceId = created.json().service.id as string;
    try {
      const catalog = await catalogServices(nani);
      const activeIds = catalog.filter((service) => service.active).map((service) => service.id);
      expect(activeIds.at(-1)).toBe(serviceId);
      expect(catalog.slice(catalog.findIndex((service) => service.id === serviceId) + 1).every((service) => !service.active)).toBe(true);
      const order = catalog.map((service) => service.id);
      const updated = await nani.app.inject({
        method: 'PATCH', url: `/api/v1/admin/services/${serviceId}`, headers: { cookie: nani.cookie },
        payload: { name: 'Orden servicio editado', baseAmountCents: 1800, durationMinutes: 20 }
      });
      expect(updated.statusCode).toBe(200);
      expect((await catalogServices(nani)).map((service) => service.id)).toEqual(order);
    } finally {
      await deleteService(serviceId);
    }
  });

  it('manda un servicio desactivado al final de la lista y lo oculta en el selector', async () => {
    const nani = await authenticated('nani');
    const created = await nani.app.inject({
      method: 'POST', url: '/api/v1/admin/services', headers: { cookie: nani.cookie },
      payload: { name: 'Orden servicio a desactivar', category: 'Pruebas', baseAmountCents: 1500, durationMinutes: 15 }
    });
    const serviceId = created.json().service.id as string;
    try {
      const disabled = await nani.app.inject({
        method: 'PATCH', url: `/api/v1/admin/services/${serviceId}`, headers: { cookie: nani.cookie },
        payload: { active: false }
      });
      expect(disabled.statusCode).toBe(200);
      const catalog = await catalogServices(nani);
      expect(catalog.at(-1)?.id).toBe(serviceId);
      expect(catalog.at(-1)?.active).toBe(false);
      expect(await selectorIds(nani)).not.toContain(serviceId);
    } finally {
      await deleteService(serviceId);
    }
  });

  it('al volver a activar deja el servicio al final de los activos y en el selector', async () => {
    const nani = await authenticated('nani');
    const created = await nani.app.inject({
      method: 'POST', url: '/api/v1/admin/services', headers: { cookie: nani.cookie },
      payload: { name: 'Orden servicio a reactivar', category: 'Pruebas', baseAmountCents: 1500, durationMinutes: 15 }
    });
    const serviceId = created.json().service.id as string;
    try {
      expect((await nani.app.inject({
        method: 'PATCH', url: `/api/v1/admin/services/${serviceId}`, headers: { cookie: nani.cookie },
        payload: { active: false }
      })).statusCode).toBe(200);
      const enabled = await nani.app.inject({
        method: 'PATCH', url: `/api/v1/admin/services/${serviceId}`, headers: { cookie: nani.cookie },
        payload: { active: true }
      });
      expect(enabled.statusCode).toBe(200);
      const catalog = await catalogServices(nani);
      expect(catalog.filter((service) => service.active).at(-1)?.id).toBe(serviceId);
      expect(catalog.slice(catalog.findIndex((service) => service.id === serviceId) + 1).every((service) => !service.active)).toBe(true);
      expect((await selectorIds(nani)).at(-1)).toBe(serviceId);
    } finally {
      await deleteService(serviceId);
    }
  });

  it('deja el inactivo detrás al crear, reordenar, desactivar, reactivar y eliminar', async () => {
    const nani = await authenticated('nani');
    const originalActive = (await catalogServices(nani)).filter((service) => service.active).map((service) => service.id);
    const createdIds: string[] = [];
    const create = async (name: string) => {
      const response = await nani.app.inject({
        method: 'POST', url: '/api/v1/admin/services', headers: { cookie: nani.cookie },
        payload: { name, category: 'Pruebas de orden', baseAmountCents: 1500, durationMinutes: 15 }
      });
      expect(response.statusCode).toBe(201);
      const id = response.json().service.id as string;
      createdIds.push(id);
      return id;
    };
    try {
      const alpha = await create('Orden ancla inactiva');
      const beta = await create('Orden fila a eliminar');
      expect((await nani.app.inject({
        method: 'PATCH', url: `/api/v1/admin/services/${alpha}`, headers: { cookie: nani.cookie },
        payload: { active: false }
      })).statusCode).toBe(200);
      let catalog = await catalogServices(nani);
      expect(catalog.at(-1)?.id).toBe(alpha);
      expect(catalog.filter((service) => service.active).at(-1)?.id).toBe(beta);

      const gamma = await create('Orden fila nueva');
      catalog = await catalogServices(nani);
      expect(catalog.filter((service) => service.active).at(-1)?.id).toBe(gamma);
      expect(catalog.at(-1)?.id).toBe(alpha);

      const activeIds = catalog.filter((service) => service.active).map((service) => service.id);
      const reordered = [gamma, ...activeIds.filter((id) => id !== gamma)];
      expect((await saveOrder(nani, reordered)).statusCode).toBe(200);
      catalog = await catalogServices(nani);
      expect(catalog.filter((service) => service.active).map((service) => service.id)).toEqual(reordered);
      expect(catalog.at(-1)?.id).toBe(alpha);

      const rejected = await saveOrder(nani, [...reordered, alpha]);
      expect(rejected.statusCode).toBe(400);
      expect((await catalogServices(nani)).map((service) => service.id)).toEqual(catalog.map((service) => service.id));

      const removed = await nani.app.inject({
        method: 'DELETE', url: `/api/v1/admin/services/${beta}`, headers: { cookie: nani.cookie }
      });
      expect(removed.statusCode).toBe(200);
      catalog = await catalogServices(nani);
      expect(catalog.at(-1)?.id).toBe(beta);
      expect(catalog.at(-2)?.id).toBe(alpha);
      expect(catalog.find((service) => service.id === beta)?.active).toBe(false);

      expect((await nani.app.inject({
        method: 'PATCH', url: `/api/v1/admin/services/${alpha}`, headers: { cookie: nani.cookie },
        payload: { active: true }
      })).statusCode).toBe(200);
      catalog = await catalogServices(nani);
      expect(catalog.filter((service) => service.active).at(-1)?.id).toBe(alpha);
      expect(catalog.at(-1)?.id).toBe(beta);
    } finally {
      for (const id of createdIds) await deleteService(id);
      expect((await saveOrder(nani, originalActive)).statusCode).toBe(200);
    }
  });

  it('cobra la seña con el importe escrito y deja igual el resto', async () => {
    const amount = 1_500_000;
    const lula = await authenticated('lula');
    const ledis = await authenticated('ledis');
    const createdIds: string[] = [];
    const prisma = new PrismaClient();
    try {
      const services = await lula.app.inject({ method: 'GET', url: '/api/v1/attendances/services', headers: { cookie: lula.cookie } });
      expect(services.json().services).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'sena', name: 'Seña' })]));

      const quoteCash = await lula.app.inject({
        method: 'POST', url: '/api/v1/attendances/quote', headers: { cookie: lula.cookie },
        payload: { serviceId: 'sena', paymentMethod: 'cash', amountCents: amount }
      });
      expect(quoteCash.statusCode).toBe(200);
      expect(quoteCash.json().quote).toMatchObject({
        baseAmountCents: amount, discountCents: 0, finalAmountCents: amount, commissionCents: 1_050_000, amountToNaniCents: 450_000
      });
      const quoteTransfer = await lula.app.inject({
        method: 'POST', url: '/api/v1/attendances/quote', headers: { cookie: lula.cookie },
        payload: { serviceIds: ['sena'], paymentMethod: 'transfer', amountCents: amount }
      });
      expect(quoteTransfer.json().quote).toMatchObject({
        baseAmountCents: amount, discountCents: 0, finalAmountCents: amount, commissionCents: 1_050_000, amountToNaniCents: 450_000
      });
      const ignoredQuote = await lula.app.inject({
        method: 'POST', url: '/api/v1/attendances/quote', headers: { cookie: lula.cookie },
        payload: { serviceId: 'perfilado-cejas', paymentMethod: 'cash', amountCents: 999 }
      });
      expect(ignoredQuote.json().quote).toMatchObject({ discountCents: 250000, finalAmountCents: 2200000 });

      const historical = await lula.app.inject({
        method: 'POST', url: '/api/v1/attendances', headers: { cookie: lula.cookie },
        payload: { clientName: 'Histórica seña', serviceId: 'perfilado-cejas', paymentMethod: 'cash', amountCents: 999 }
      });
      expect(historical.statusCode).toBe(201);
      createdIds.push(historical.json().attendance.id);
      expect(historical.json().attendance).toMatchObject({
        baseAmountCents: 2450000, discountCents: 250000, finalAmountCents: 2200000, commissionCents: 1540000, amountToNaniCents: 660000
      });

      const cash = await lula.app.inject({
        method: 'POST', url: '/api/v1/attendances', headers: { cookie: lula.cookie },
        payload: { clientName: 'Clienta seña efectivo', serviceId: 'sena', paymentMethod: 'cash', amountCents: amount, status: 'cancelled' }
      });
      expect(cash.statusCode).toBe(201);
      createdIds.push(cash.json().attendance.id);
      expect(cash.json().attendance).toMatchObject({
        status: 'performed', paymentMethod: 'cash', serviceId: 'sena',
        baseAmountCents: amount, discountCents: 0, finalAmountCents: amount, commissionCents: 1_050_000, amountToNaniCents: 450_000
      });
      const transfer = await lula.app.inject({
        method: 'POST', url: '/api/v1/attendances', headers: { cookie: lula.cookie },
        payload: { clientName: 'Clienta seña transferencia', serviceIds: ['sena'], paymentMethod: 'transfer', amountCents: amount }
      });
      expect(transfer.statusCode).toBe(201);
      createdIds.push(transfer.json().attendance.id);
      expect(transfer.json().attendance).toMatchObject({
        status: 'performed', paymentMethod: 'transfer',
        baseAmountCents: amount, discountCents: 0, finalAmountCents: amount, commissionCents: 1_050_000, amountToNaniCents: 450_000
      });
      const ledisCash = await ledis.app.inject({
        method: 'POST', url: '/api/v1/attendances', headers: { cookie: ledis.cookie },
        payload: { clientName: 'Clienta seña ledis', serviceId: 'sena', paymentMethod: 'cash', amountCents: amount }
      });
      expect(ledisCash.statusCode).toBe(201);
      createdIds.push(ledisCash.json().attendance.id);
      expect(ledisCash.json().attendance).toMatchObject({
        discountCents: 0, finalAmountCents: amount, commissionCents: 1_050_000, amountToNaniCents: 450_000
      });

      const kept = await lula.app.inject({
        method: 'PATCH', url: `/api/v1/attendances/${cash.json().attendance.id}`, headers: { cookie: lula.cookie },
        payload: { clientName: 'Clienta seña editada', serviceId: 'sena', paymentMethod: 'transfer' }
      });
      expect(kept.statusCode).toBe(200);
      expect(kept.json().attendance).toMatchObject({
        clientName: 'Clienta seña editada', paymentMethod: 'transfer', status: 'performed',
        baseAmountCents: amount, discountCents: 0, finalAmountCents: amount, commissionCents: 1_050_000, amountToNaniCents: 450_000
      });
      const changed = await lula.app.inject({
        method: 'PATCH', url: `/api/v1/attendances/${transfer.json().attendance.id}`, headers: { cookie: lula.cookie },
        payload: { clientName: 'Clienta seña nueva', serviceId: 'sena', paymentMethod: 'cash', amountCents: 2_000_000 }
      });
      expect(changed.statusCode).toBe(200);
      expect(changed.json().attendance).toMatchObject({
        baseAmountCents: 2_000_000, discountCents: 0, finalAmountCents: 2_000_000, commissionCents: 1_400_000, amountToNaniCents: 600_000
      });
      const zeroEdit = await lula.app.inject({
        method: 'PATCH', url: `/api/v1/attendances/${cash.json().attendance.id}`, headers: { cookie: lula.cookie },
        payload: { clientName: 'No debe cambiar', serviceId: 'sena', paymentMethod: 'cash', amountCents: 0 }
      });
      expect(zeroEdit.statusCode).toBe(400);
      expect(zeroEdit.json().error.fields.amountCents).toMatch(/mayor a cero/i);
      const keptAfter = await lula.app.inject({ method: 'GET', url: `/api/v1/attendances/${cash.json().attendance.id}`, headers: { cookie: lula.cookie } });
      expect(keptAfter.json().attendance).toMatchObject({ clientName: 'Clienta seña editada', finalAmountCents: amount });

      const still = await lula.app.inject({ method: 'GET', url: `/api/v1/attendances/${historical.json().attendance.id}`, headers: { cookie: lula.cookie } });
      expect(still.json().attendance).toMatchObject({
        clientName: 'Histórica seña', baseAmountCents: 2450000, discountCents: 250000, finalAmountCents: 2200000
      });

      for (const amountCents of [undefined, 0, -100]) {
        const rejected = await lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: lula.cookie },
          payload: { clientName: 'Seña inválida', serviceId: 'sena', paymentMethod: 'cash', ...(amountCents === undefined ? {} : { amountCents }) }
        });
        expect(rejected.statusCode).toBe(400);
        expect(rejected.json().error.fields.amountCents).toMatch(/mayor a cero/i);
      }
      const emptyQuote = await lula.app.inject({
        method: 'POST', url: '/api/v1/attendances/quote', headers: { cookie: lula.cookie },
        payload: { serviceId: 'sena', paymentMethod: 'transfer', amountCents: 0 }
      });
      expect(emptyQuote.statusCode).toBe(400);
      expect(emptyQuote.json().error.fields.amountCents).toMatch(/mayor a cero/i);
      const mixed = await lula.app.inject({
        method: 'POST', url: '/api/v1/attendances', headers: { cookie: lula.cookie },
        payload: { clientName: 'Seña mezclada', serviceIds: ['sena', 'perfilado-cejas'], paymentMethod: 'cash', amountCents: amount }
      });
      expect(mixed.statusCode).toBe(400);
      expect(mixed.json().error.fields.serviceIds).toMatch(/seña/i);
      const mixedQuote = await lula.app.inject({
        method: 'POST', url: '/api/v1/attendances/quote', headers: { cookie: lula.cookie },
        payload: { serviceIds: ['perfilado-cejas', 'sena'], paymentMethod: 'transfer', amountCents: amount }
      });
      expect(mixedQuote.statusCode).toBe(400);
      expect(mixedQuote.json().error.fields.serviceIds).toMatch(/seña/i);
      const recent = await lula.app.inject({ method: 'GET', url: '/api/v1/attendances/recent', headers: { cookie: lula.cookie } });
      expect(recent.json().attendances.some((attendance: { clientName: string }) => attendance.clientName === 'Seña inválida' || attendance.clientName === 'Seña mezclada')).toBe(false);

      const mixedTarget = await lula.app.inject({
        method: 'POST', url: '/api/v1/attendances', headers: { cookie: lula.cookie },
        payload: { clientName: 'Seña intacta', serviceId: 'sena', paymentMethod: 'cash', amountCents: amount }
      });
      expect(mixedTarget.statusCode).toBe(201);
      createdIds.push(mixedTarget.json().attendance.id);
      const mixedPatch = await lula.app.inject({
        method: 'PATCH', url: `/api/v1/attendances/${mixedTarget.json().attendance.id}`, headers: { cookie: lula.cookie },
        payload: { clientName: 'No debe mezclar', serviceIds: ['sena', 'perfilado-cejas'], paymentMethod: 'cash', amountCents: amount }
      });
      expect(mixedPatch.statusCode).toBe(400);
      expect(mixedPatch.json().error.fields.serviceIds).toMatch(/seña/i);
      const mixedAfter = await lula.app.inject({ method: 'GET', url: `/api/v1/attendances/${mixedTarget.json().attendance.id}`, headers: { cookie: lula.cookie } });
      expect(mixedAfter.json().attendance).toMatchObject({ clientName: 'Seña intacta', serviceId: 'sena', finalAmountCents: amount, status: 'performed' });

      const other = await lula.app.inject({
        method: 'POST', url: '/api/v1/attendances', headers: { cookie: lula.cookie },
        payload: { clientName: 'Perfilado intacto', serviceId: 'perfilado-cejas', paymentMethod: 'cash' }
      });
      expect(other.statusCode).toBe(201);
      createdIds.push(other.json().attendance.id);
      const toSena = await lula.app.inject({
        method: 'PATCH', url: `/api/v1/attendances/${other.json().attendance.id}`, headers: { cookie: lula.cookie },
        payload: { clientName: 'No debe pasar a seña', serviceId: 'sena', paymentMethod: 'cash' }
      });
      expect(toSena.statusCode).toBe(400);
      expect(toSena.json().error.fields.amountCents).toMatch(/mayor a cero/i);
      const otherAfter = await lula.app.inject({ method: 'GET', url: `/api/v1/attendances/${other.json().attendance.id}`, headers: { cookie: lula.cookie } });
      expect(otherAfter.json().attendance).toMatchObject({ clientName: 'Perfilado intacto', serviceId: 'perfilado-cejas', finalAmountCents: 2_200_000 });

      const fromSena = await lula.app.inject({
        method: 'POST', url: '/api/v1/attendances', headers: { cookie: lula.cookie },
        payload: { clientName: 'Seña a perfilado', serviceId: 'sena', paymentMethod: 'cash', amountCents: amount }
      });
      expect(fromSena.statusCode).toBe(201);
      createdIds.push(fromSena.json().attendance.id);
      const switched = await lula.app.inject({
        method: 'PATCH', url: `/api/v1/attendances/${fromSena.json().attendance.id}`, headers: { cookie: lula.cookie },
        payload: { clientName: 'Seña a perfilado', serviceId: 'perfilado-cejas', paymentMethod: 'cash' }
      });
      expect(switched.statusCode).toBe(200);
      expect(switched.json().attendance).toMatchObject({
        serviceId: 'perfilado-cejas', baseAmountCents: 2_450_000, discountCents: 250_000, finalAmountCents: 2_200_000, commissionCents: 1_540_000, amountToNaniCents: 660_000
      });

      for (const status of ['cancelled', 'absent'] as const) {
        const quote = await lula.app.inject({
          method: 'POST', url: '/api/v1/attendances/quote', headers: { cookie: lula.cookie },
          payload: { serviceId: 'sena', paymentMethod: 'transfer', amountCents: amount, status }
        });
        expect(quote.statusCode).toBe(200);
        expect(quote.json().quote).toMatchObject({
          baseAmountCents: amount, discountCents: 0, finalAmountCents: amount, commissionCents: 1_050_000, amountToNaniCents: 450_000
        });
        const saved = await lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: lula.cookie },
          payload: { clientName: `Seña ${status}`, serviceId: 'sena', paymentMethod: 'cash', amountCents: amount }
        });
        expect(saved.statusCode).toBe(201);
        createdIds.push(saved.json().attendance.id);
        const patched = await lula.app.inject({
          method: 'PATCH', url: `/api/v1/attendances/${saved.json().attendance.id}`, headers: { cookie: lula.cookie },
          payload: { clientName: `Seña ${status}`, serviceId: 'sena', paymentMethod: 'cash', status }
        });
        expect(patched.statusCode).toBe(200);
        expect(patched.json().attendance).toMatchObject({
          status: 'performed', baseAmountCents: amount, discountCents: 0, finalAmountCents: amount, commissionCents: 1_050_000, amountToNaniCents: 450_000
        });
      }

      expect(calculateAttendanceAmounts('lola', { id: 'sena', name: 'Seña', baseAmountCents: 0 }, 'cash', 'performed', amount)).toMatchObject({
        baseAmountCents: amount, discountCents: 0, finalAmountCents: amount, commissionCents: 900_000, amountToNaniCents: 600_000
      });
      expect(calculateAttendanceAmounts('nani', { id: 'sena', name: 'Seña', baseAmountCents: 0 }, 'transfer', 'performed', amount)).toMatchObject({
        discountCents: 0, finalAmountCents: amount, commissionCents: amount, amountToNaniCents: 0
      });
      expect(calculateAttendanceAmounts('lula', { id: 'perfilado-cejas', name: 'Perfilado', baseAmountCents: 2450000 }, 'cash', 'performed', 999)).toMatchObject({
        baseAmountCents: 2450000, discountCents: 250000, finalAmountCents: 2200000
      });
    } finally {
      if (createdIds.length) await prisma.attendance.deleteMany({ where: { id: { in: createdIds } } });
      await prisma.$disconnect();
    }
  });

  it('muestra la seña a una empleada nueva', async () => {
    const nani = await authenticated('nani');
    const created = await nani.app.inject({
      method: 'POST', url: '/api/v1/admin/employees', headers: { cookie: nani.cookie },
      payload: { displayName: 'Empleada seña', pin: '4321' }
    });
    expect(created.statusCode).toBe(201);
    const employeeId = created.json().employee.id as string;
    const prisma = new PrismaClient();
    try {
      const login = await nani.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { userId: employeeId, pin: '4321' } });
      expect(login.statusCode).toBe(200);
      const header = Array.isArray(login.headers['set-cookie']) ? login.headers['set-cookie'][0] : login.headers['set-cookie'];
      const services = await nani.app.inject({
        method: 'GET', url: '/api/v1/attendances/services', headers: { cookie: header?.split(';')[0] }
      });
      expect(services.statusCode).toBe(200);
      expect(services.json().services).toEqual([expect.objectContaining({ id: 'sena', name: 'Seña' })]);
    } finally {
      await prisma.user.delete({ where: { id: employeeId } });
      await prisma.$disconnect();
    }
  });

  describe('venta de producto en la atención', () => {
    function todayInArgentina() {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    }

    async function openWorld() {
      const nani = await authenticated('nani');
      const lula = await authenticated('lula');
      const prisma = new PrismaClient();
      const date = todayInArgentina();
      const previousRemittance = await prisma.dailyRemittance.findUnique({ where: { businessDate_employeeId: { businessDate: date, employeeId: 'lula' } } });
      const previousClosure = await prisma.dailyClosure.findUnique({ where: { businessDate: date } });
      const createdProductIds: string[] = [];
      const createdPurchaseIds: string[] = [];
      const createdSaleIds: string[] = [];
      const createdAttendanceIds: string[] = [];
      return {
        nani, lula, prisma, date, createdProductIds, createdPurchaseIds, createdSaleIds, createdAttendanceIds,
        async cleanup() {
          const linkedSales = createdAttendanceIds.length
            ? await prisma.productSale.findMany({ where: { attendanceId: { in: createdAttendanceIds } }, select: { id: true } })
            : [];
          const saleIds = [...new Set([...createdSaleIds, ...linkedSales.map((sale) => sale.id)])];
          if (saleIds.length) {
            await prisma.productSaleItem.deleteMany({ where: { saleId: { in: saleIds } } });
            await prisma.productSale.deleteMany({ where: { id: { in: saleIds } } });
            await prisma.auditLog.deleteMany({ where: { entityType: 'ProductSale', entityId: { in: saleIds } } });
          }
          if (createdAttendanceIds.length) {
            await prisma.attendance.deleteMany({ where: { id: { in: createdAttendanceIds } } });
            await prisma.auditLog.deleteMany({ where: { entityType: 'Attendance', entityId: { in: createdAttendanceIds } } });
          }
          if (createdProductIds.length) {
            const purchases = await prisma.productPurchase.findMany({ where: { productId: { in: createdProductIds } }, select: { id: true } });
            if (purchases.length) await prisma.auditLog.deleteMany({ where: { entityType: 'ProductPurchase', entityId: { in: purchases.map((purchase) => purchase.id) } } });
            await prisma.productPurchase.deleteMany({ where: { productId: { in: createdProductIds } } });
            await prisma.product.deleteMany({ where: { id: { in: createdProductIds } } });
            await prisma.auditLog.deleteMany({ where: { entityType: 'Product', entityId: { in: createdProductIds } } });
          }
          if (createdPurchaseIds.length) await prisma.auditLog.deleteMany({ where: { entityType: 'ProductPurchase', entityId: { in: createdPurchaseIds } } });
          if (previousRemittance) {
            await prisma.dailyRemittance.update({
              where: { businessDate_employeeId: { businessDate: date, employeeId: 'lula' } },
              data: { amountCents: previousRemittance.amountCents, sentAt: previousRemittance.sentAt, receivedAt: previousRemittance.receivedAt, receivedById: previousRemittance.receivedById }
            });
          } else {
            await prisma.dailyRemittance.deleteMany({ where: { businessDate: date, employeeId: 'lula' } });
          }
          if (previousClosure) {
            await prisma.dailyClosure.update({
              where: { businessDate: date },
              data: { confirmedAt: previousClosure.confirmedAt, confirmedById: previousClosure.confirmedById, reopenedAt: previousClosure.reopenedAt, reopenedById: previousClosure.reopenedById }
            });
          } else {
            await prisma.dailyClosure.deleteMany({ where: { businessDate: date } });
          }
          await prisma.$disconnect();
        }
      };
    }

    async function createProduct(world: Awaited<ReturnType<typeof openWorld>>, name: string, supplierType: 'once' | 'local', quantity: number) {
      const created = await world.nani.app.inject({
        method: 'POST', url: '/api/v1/admin/products', headers: { cookie: world.nani.cookie },
        payload: { name, supplierType, supplierName: 'Prueba atención', currentCostCents: 4000, salePriceCents: 10000, lowStockThreshold: 1 }
      });
      expect(created.statusCode).toBe(201);
      const productId = created.json().product.id as string;
      world.createdProductIds.push(productId);
      if (quantity > 0) {
        const purchase = await world.nani.app.inject({
          method: 'POST', url: `/api/v1/admin/products/${productId}/purchases`, headers: { cookie: world.nani.cookie },
          payload: { quantity, unitCostCents: 4000, salePriceCents: 10000, supplierName: 'Prueba atención', purchasedAt: world.date }
        });
        expect(purchase.statusCode).toBe(201);
        world.createdPurchaseIds.push(purchase.json().purchase.id as string);
      }
      return productId;
    }

    async function stockOf(world: Awaited<ReturnType<typeof openWorld>>, productId: string) {
      const listed = await world.nani.app.inject({ method: 'GET', url: '/api/v1/products', headers: { cookie: world.nani.cookie } });
      return listed.json().products.find((product: { id: string }) => product.id === productId).stock as number;
    }

    async function lulaDay(world: Awaited<ReturnType<typeof openWorld>>) {
      const summary = await world.nani.app.inject({ method: 'GET', url: `/api/v1/admin/daily-summary?date=${world.date}`, headers: { cookie: world.nani.cookie } });
      expect(summary.statusCode).toBe(200);
      return summary.json().employees.find((employee: { employeeId: string }) => employee.employeeId === 'lula');
    }

    it('guarda solo el servicio y no crea una venta', async () => {
      const world = await openWorld();
      try {
        const response = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: { clientName: 'Pepa solo servicio', serviceId: 'perfilado-cejas', paymentMethod: 'transfer' }
        });
        expect(response.statusCode).toBe(201);
        world.createdAttendanceIds.push(response.json().attendance.id);
        expect(response.json().sale).toBeUndefined();
        expect(await world.prisma.productSale.count({ where: { clientName: 'Pepa solo servicio' } })).toBe(0);
      } finally {
        await world.cleanup();
      }
    });

    it('guarda servicio y productos juntos, y si no hay stock no deja ninguno', async () => {
      const world = await openWorld();
      try {
        const productId = await createProduct(world, 'Fortificador sin stock', 'local', 0);
        const rejected = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: {
            clientName: 'Pepa sin stock', serviceId: 'perfilado-cejas', paymentMethod: 'transfer',
            productSale: { paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
          }
        });
        expect(rejected.statusCode).toBe(409);
        expect(rejected.json().error.message).toContain('Fortificador sin stock');
        expect(await world.prisma.attendance.findFirst({ where: { clientName: 'Pepa sin stock' } })).toBeNull();
        expect(await world.prisma.productSale.findFirst({ where: { clientName: 'Pepa sin stock' } })).toBeNull();
        expect(await stockOf(world, productId)).toBe(0);

        const purchase = await world.nani.app.inject({
          method: 'POST', url: `/api/v1/admin/products/${productId}/purchases`, headers: { cookie: world.nani.cookie },
          payload: { quantity: 2, unitCostCents: 4000, salePriceCents: 10000, supplierName: 'Prueba atención', purchasedAt: world.date }
        });
        expect(purchase.statusCode).toBe(201);
        const saved = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: {
            clientName: 'Pepa con stock', serviceId: 'perfilado-cejas', paymentMethod: 'transfer',
            productSale: { paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
          }
        });
        expect(saved.statusCode).toBe(201);
        world.createdAttendanceIds.push(saved.json().attendance.id);
        world.createdSaleIds.push(saved.json().sale.id);
        expect(saved.json().sale.attendanceId).toBe(saved.json().attendance.id);
        expect(saved.json().sale.items).toEqual([expect.objectContaining({ quantity: 1 })]);
        expect(saved.json().sale.totalCents).toBe(10000);
        expect(await stockOf(world, productId)).toBe(1);
      } finally {
        await world.cleanup();
      }
    });

    it('guarda solo el producto, sin atención y sin vínculo', async () => {
      const world = await openWorld();
      try {
        const productId = await createProduct(world, 'Fortificador suelto', 'local', 1);
        expect((await world.lula.app.inject({
          method: 'POST', url: '/api/v1/product-sales', headers: { cookie: world.lula.cookie },
          payload: { clientName: 'Pepa sin cantidad', paymentMethod: 'cash', items: [] }
        })).statusCode).toBe(400);
        const before = await world.prisma.attendance.count({ where: { clientName: 'Pepa solo producto' } });
        const saved = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/product-sales', headers: { cookie: world.lula.cookie },
          payload: { clientName: 'Pepa solo producto', paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
        });
        expect(saved.statusCode).toBe(201);
        world.createdSaleIds.push(saved.json().sale.id);
        expect(saved.json().sale.attendanceId).toBeNull();
        expect(await world.prisma.attendance.count({ where: { clientName: 'Pepa solo producto' } })).toBe(before);
        const recent = await world.lula.app.inject({ method: 'GET', url: `/api/v1/product-sales/recent?date=${world.date}`, headers: { cookie: world.lula.cookie } });
        expect(recent.json().sales).toEqual(expect.arrayContaining([expect.objectContaining({ id: saved.json().sale.id, attendanceId: null, clientName: 'Pepa solo producto' })]));
      } finally {
        await world.cleanup();
      }
    });

    it('no vende productos en una atención cancelada o ausente', async () => {
      const world = await openWorld();
      try {
        const productId = await createProduct(world, 'Fortificador estado', 'local', 2);
        for (const status of ['cancelled', 'absent'] as const) {
          const rejected = await world.lula.app.inject({
            method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
            payload: {
              clientName: `Pepa ${status} con producto`, serviceId: 'perfilado-cejas', paymentMethod: 'cash', status,
              productSale: { paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
            }
          });
          expect(rejected.statusCode).toBe(400);
          expect(await world.prisma.attendance.findFirst({ where: { clientName: `Pepa ${status} con producto` } })).toBeNull();
          const saved = await world.lula.app.inject({
            method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
            payload: { clientName: `Pepa ${status} sin producto`, serviceId: 'perfilado-cejas', paymentMethod: 'cash', status }
          });
          expect(saved.statusCode).toBe(201);
          world.createdAttendanceIds.push(saved.json().attendance.id);
          expect(await world.prisma.productSale.count({ where: { clientName: `Pepa ${status} sin producto` } })).toBe(0);
          const later = await world.lula.app.inject({
            method: 'POST', url: '/api/v1/product-sales', headers: { cookie: world.lula.cookie },
            payload: { attendanceId: saved.json().attendance.id, clientName: 'Otro nombre', paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
          });
          expect(later.statusCode).toBe(409);
          expect(later.json().error.code).toBe('ATTENDANCE_NOT_PERFORMED');
        }
        expect(await stockOf(world, productId)).toBe(2);
      } finally {
        await world.cleanup();
      }
    });

    it('cuelga la venta de la visita indicada y no de la otra con el mismo nombre', async () => {
      const world = await openWorld();
      try {
        const productId = await createProduct(world, 'Fortificador segunda visita', 'local', 1);
        const first = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: { clientName: 'Pepa dos visitas', serviceId: 'perfilado-cejas', paymentMethod: 'transfer' }
        });
        const second = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: {
            clientName: 'Pepa dos visitas', serviceId: 'perfilado-cejas', paymentMethod: 'transfer',
            productSale: { paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
          }
        });
        expect(first.statusCode).toBe(201);
        expect(second.statusCode).toBe(201);
        world.createdAttendanceIds.push(first.json().attendance.id, second.json().attendance.id);
        world.createdSaleIds.push(second.json().sale.id);
        expect(second.json().sale.attendanceId).toBe(second.json().attendance.id);
        expect(await world.prisma.productSale.count({ where: { attendanceId: first.json().attendance.id } })).toBe(0);
      } finally {
        await world.cleanup();
      }
    });

    it('permite sumar una venta a una atención realizada y la rechaza fuera de regla', async () => {
      const world = await openWorld();
      try {
        const productId = await createProduct(world, 'Fortificador después', 'local', 3);
        const created = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: { clientName: 'Pepa agregar', serviceId: 'perfilado-cejas', paymentMethod: 'transfer' }
        });
        const attendanceId = created.json().attendance.id as string;
        world.createdAttendanceIds.push(attendanceId);
        const added = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/product-sales', headers: { cookie: world.lula.cookie },
          payload: { attendanceId, clientName: 'Otro nombre', paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
        });
        expect(added.statusCode).toBe(201);
        world.createdSaleIds.push(added.json().sale.id);
        expect(added.json().sale).toMatchObject({ attendanceId, clientName: 'Pepa agregar', paymentMethod: 'cash' });
        expect(await stockOf(world, productId)).toBe(2);
        const duplicate = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/product-sales', headers: { cookie: world.lula.cookie },
          payload: { attendanceId, clientName: 'Pepa agregar', paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
        });
        expect(duplicate.statusCode).toBe(409);
        expect(await stockOf(world, productId)).toBe(2);
        const cancelled = await world.lula.app.inject({
          method: 'POST', url: `/api/v1/product-sales/${added.json().sale.id}/cancel`, headers: { cookie: world.lula.cookie }
        });
        expect(cancelled.statusCode).toBe(200);
        expect(await stockOf(world, productId)).toBe(3);
        const again = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/product-sales', headers: { cookie: world.lula.cookie },
          payload: { attendanceId, clientName: 'Pepa agregar', paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
        });
        expect(again.statusCode).toBe(201);
        world.createdSaleIds.push(again.json().sale.id);
        expect(again.json().sale.attendanceId).toBe(attendanceId);
        expect(await stockOf(world, productId)).toBe(2);

        const other = await authenticated('lola');
        const foreign = await other.app.inject({
          method: 'POST', url: '/api/v1/product-sales', headers: { cookie: other.cookie },
          payload: { attendanceId, clientName: 'Pepa agregar', paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
        });
        expect(foreign.statusCode).toBe(404);
        expect(await stockOf(world, productId)).toBe(2);

        const expiredAttendance = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: { clientName: 'Pepa vencida', serviceId: 'perfilado-cejas', paymentMethod: 'transfer' }
        });
        const expiredId = expiredAttendance.json().attendance.id as string;
        world.createdAttendanceIds.push(expiredId);
        await world.prisma.attendance.update({ where: { id: expiredId }, data: { createdAt: new Date(Date.now() - 48 * 60 * 60 * 1000) } });
        const expired = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/product-sales', headers: { cookie: world.lula.cookie },
          payload: { attendanceId: expiredId, clientName: 'Pepa vencida', paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
        });
        expect(expired.statusCode).toBe(409);
        expect(expired.json().error.code).toBe('EDIT_WINDOW_EXPIRED');

        const otherDay = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: { clientName: 'Pepa otro día', serviceId: 'perfilado-cejas', paymentMethod: 'transfer' }
        });
        const otherDayId = otherDay.json().attendance.id as string;
        world.createdAttendanceIds.push(otherDayId);
        const boundary = new Date(new Date(`${world.date}T00:00:00-03:00`).getTime() - 60 * 1000);
        await world.prisma.attendance.update({ where: { id: otherDayId }, data: { createdAt: boundary } });
        const mismatched = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/product-sales', headers: { cookie: world.lula.cookie },
          payload: { attendanceId: otherDayId, clientName: 'Pepa otro día', paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
        });
        expect(mismatched.statusCode).toBe(409);
        const withinWindow = Date.now() < boundary.getTime() + 24 * 60 * 60 * 1000;
        expect(mismatched.json().error.code).toBe(withinWindow ? 'ATTENDANCE_DAY_MISMATCH' : 'EDIT_WINDOW_EXPIRED');

        const closedAttendance = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: { clientName: 'Pepa cierre', serviceId: 'perfilado-cejas', paymentMethod: 'transfer' }
        });
        const closedId = closedAttendance.json().attendance.id as string;
        world.createdAttendanceIds.push(closedId);
        await world.prisma.dailyClosure.upsert({
          where: { businessDate: world.date },
          update: { confirmedAt: new Date(), reopenedAt: null, reopenedById: null },
          create: { id: `closure-${world.date}`, businessDate: world.date, confirmedAt: new Date(), confirmedById: 'nani' }
        });
        const closed = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/product-sales', headers: { cookie: world.lula.cookie },
          payload: { attendanceId: closedId, clientName: 'Pepa cierre', paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
        });
        expect(closed.statusCode).toBe(409);
        expect(closed.json().error.code).toBe('DAY_CLOSED');
        await world.prisma.dailyClosure.update({
          where: { businessDate: world.date },
          data: { reopenedAt: new Date(), reopenedById: 'nani' }
        });

        const sentAttendance = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: { clientName: 'Pepa entrega', serviceId: 'perfilado-cejas', paymentMethod: 'transfer' }
        });
        const sentId = sentAttendance.json().attendance.id as string;
        world.createdAttendanceIds.push(sentId);
        expect((await world.lula.app.inject({ method: 'POST', url: `/api/v1/daily-remittances/${world.date}/mark-sent`, headers: { cookie: world.lula.cookie } })).statusCode).toBe(200);
        const sent = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/product-sales', headers: { cookie: world.lula.cookie },
          payload: { attendanceId: sentId, clientName: 'Pepa entrega', paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
        });
        expect(sent.statusCode).toBe(409);
        expect(sent.json().error.code).toBe('REMITTANCE_SENT');
        expect(await stockOf(world, productId)).toBe(2);
      } finally {
        await world.cleanup();
      }
    });

    it('guarda el servicio por transferencia y el producto en efectivo, y el resumen suma cada medio', async () => {
      const world = await openWorld();
      try {
        const productId = await createProduct(world, 'Fortificador efectivo', 'local', 1);
        const before = await lulaDay(world);
        const saved = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: {
            clientName: 'Pepa medios', serviceId: 'perfilado-cejas', paymentMethod: 'transfer',
            productSale: { paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
          }
        });
        expect(saved.statusCode).toBe(201);
        world.createdAttendanceIds.push(saved.json().attendance.id);
        world.createdSaleIds.push(saved.json().sale.id);
        expect(saved.json().attendance.paymentMethod).toBe('transfer');
        expect(saved.json().attendance.finalAmountCents).toBe(2450000);
        expect(saved.json().sale.paymentMethod).toBe('cash');
        expect(saved.json().sale.totalCents).toBe(10000);
        const after = await lulaDay(world);
        expect(after.transferCents - before.transferCents).toBe(2450000);
        expect(after.cashCents - before.cashCents).toBe(10000);
        const summary = await world.nani.app.inject({ method: 'GET', url: `/api/v1/admin/daily-summary?date=${world.date}`, headers: { cookie: world.nani.cookie } });
        expect(summary.json().productSales).toEqual(expect.arrayContaining([
          expect.objectContaining({ id: saved.json().sale.id, attendanceId: saved.json().attendance.id, paymentMethod: 'cash', sellerId: 'lula' })
        ]));
      } finally {
        await world.cleanup();
      }
    });

    it('aplica la caja común de Once y la entrega del proveedor local cuando la venta sale con la atención', async () => {
      const world = await openWorld();
      try {
        const onceId = await createProduct(world, 'Rimel Once atención', 'once', 1);
        const localId = await createProduct(world, 'Rimel local atención', 'local', 1);
        const before = await lulaDay(world);
        const onceSaved = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: {
            clientName: 'Pepa once', serviceId: 'perfilado-cejas', paymentMethod: 'transfer',
            productSale: { paymentMethod: 'cash', items: [{ productId: onceId, quantity: 1 }] }
          }
        });
        expect(onceSaved.statusCode).toBe(201);
        world.createdAttendanceIds.push(onceSaved.json().attendance.id);
        world.createdSaleIds.push(onceSaved.json().sale.id);
        expect(onceSaved.json().sale).toMatchObject({ employeeCommissionCents: 0, amountToNaniCents: 0, commonBoxCents: 10000 });
        const localSaved = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: {
            clientName: 'Pepa local', serviceId: 'perfilado-cejas', paymentMethod: 'transfer',
            productSale: { paymentMethod: 'cash', items: [{ productId: localId, quantity: 1 }] }
          }
        });
        expect(localSaved.statusCode).toBe(201);
        world.createdAttendanceIds.push(localSaved.json().attendance.id);
        world.createdSaleIds.push(localSaved.json().sale.id);
        expect(localSaved.json().sale).toMatchObject({ employeeCommissionCents: 2400, amountToNaniCents: 7600, commonBoxCents: 0 });
        const after = await lulaDay(world);
        expect(after.commonBoxCents - before.commonBoxCents).toBe(10000);
        expect(after.productAmountToNaniCents - before.productAmountToNaniCents).toBe(7600);
        expect(after.amountToNaniCents - before.amountToNaniCents).toBe(735000 * 2 + 7600);
      } finally {
        await world.cleanup();
      }
    });

    it('al guardar un servicio con un producto Once reabre la entrega ya enviada y recibida', async () => {
      const world = await openWorld();
      try {
        const onceId = await createProduct(world, 'Rimel Once reabre entrega', 'once', 1);
        expect((await world.lula.app.inject({ method: 'POST', url: `/api/v1/daily-remittances/${world.date}/mark-sent`, headers: { cookie: world.lula.cookie } })).statusCode).toBe(200);
        expect((await world.nani.app.inject({ method: 'POST', url: `/api/v1/admin/daily-remittances/${world.date}/lula/mark-received`, headers: { cookie: world.nani.cookie } })).statusCode).toBe(200);
        const saved = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: {
            clientName: 'Pepa once reabre', serviceId: 'perfilado-cejas', paymentMethod: 'transfer',
            productSale: { paymentMethod: 'cash', items: [{ productId: onceId, quantity: 1 }] }
          }
        });
        expect(saved.statusCode).toBe(201);
        world.createdAttendanceIds.push(saved.json().attendance.id);
        world.createdSaleIds.push(saved.json().sale.id);
        const remittance = await world.prisma.dailyRemittance.findUnique({ where: { businessDate_employeeId: { businessDate: world.date, employeeId: 'lula' } } });
        expect(remittance).toMatchObject({ sentAt: null, receivedAt: null, receivedById: null });
      } finally {
        await world.cleanup();
      }
    });

    it('rechaza dos líneas del mismo producto en el alta combinada', async () => {
      const world = await openWorld();
      try {
        const productId = await createProduct(world, 'Fortificador repetido', 'local', 2);
        const rejected = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: {
            clientName: 'Pepa producto repetido', serviceId: 'perfilado-cejas', paymentMethod: 'transfer',
            productSale: { paymentMethod: 'cash', items: [{ productId, quantity: 1 }, { productId, quantity: 1 }] }
          }
        });
        expect(rejected.statusCode).toBe(400);
        expect(await world.prisma.attendance.findFirst({ where: { clientName: 'Pepa producto repetido' } })).toBeNull();
        expect(await world.prisma.productSale.count({ where: { clientName: 'Pepa producto repetido' } })).toBe(0);
        expect(await stockOf(world, productId)).toBe(2);
      } finally {
        await world.cleanup();
      }
    });

    it('permite vender un producto junto con la seña', async () => {
      const world = await openWorld();
      const linked = await world.prisma.user.findUnique({ where: { id: 'lula' }, include: { services: { where: { id: 'sena' }, select: { id: true } } } });
      const hadSena = Boolean(linked?.services.length);
      if (!hadSena) await world.prisma.user.update({ where: { id: 'lula' }, data: { services: { connect: { id: 'sena' } } } });
      try {
        const productId = await createProduct(world, 'Fortificador seña', 'local', 1);
        const saved = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: {
            clientName: 'Pepa seña', serviceId: 'sena', paymentMethod: 'transfer', amountCents: 500000,
            productSale: { paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
          }
        });
        expect(saved.statusCode).toBe(201);
        world.createdAttendanceIds.push(saved.json().attendance.id);
        world.createdSaleIds.push(saved.json().sale.id);
        expect(saved.json().attendance.status).toBe('performed');
        expect(saved.json().sale.attendanceId).toBe(saved.json().attendance.id);
      } finally {
        if (!hadSena) await world.prisma.user.update({ where: { id: 'lula' }, data: { services: { disconnect: { id: 'sena' } } } });
        await world.cleanup();
      }
    });

    it('no guarda la atención con productos si el día o el mes ya están cerrados', async () => {
      const world = await openWorld();
      const month = world.date.slice(0, 7);
      const previousMonth = await world.prisma.monthlyClosure.findUnique({ where: { month } });
      try {
        const productId = await createProduct(world, 'Fortificador cierre combinado', 'local', 2);
        await world.prisma.dailyClosure.upsert({
          where: { businessDate: world.date },
          update: { confirmedAt: new Date(), reopenedAt: null, reopenedById: null },
          create: { id: `closure-${world.date}`, businessDate: world.date, confirmedAt: new Date(), confirmedById: 'nani' }
        });
        const dayClosed = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: {
            clientName: 'Pepa día cerrado con producto', serviceId: 'perfilado-cejas', paymentMethod: 'transfer',
            productSale: { paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
          }
        });
        expect(dayClosed.statusCode).toBe(409);
        expect(dayClosed.json().error.code).toBe('DAY_CLOSED');
        expect(await world.prisma.attendance.findFirst({ where: { clientName: 'Pepa día cerrado con producto' } })).toBeNull();
        expect(await world.prisma.productSale.count({ where: { clientName: 'Pepa día cerrado con producto' } })).toBe(0);
        expect(await stockOf(world, productId)).toBe(2);
        await world.prisma.dailyClosure.update({ where: { businessDate: world.date }, data: { reopenedAt: new Date(), reopenedById: 'nani' } });

        await world.prisma.monthlyClosure.upsert({
          where: { month },
          update: { confirmedAt: new Date(), reopenedAt: null, reopenedById: null },
          create: { id: `month-${month}`, month, confirmedAt: new Date(), confirmedById: 'nani' }
        });
        const monthClosed = await world.lula.app.inject({
          method: 'POST', url: '/api/v1/attendances', headers: { cookie: world.lula.cookie },
          payload: {
            clientName: 'Pepa mes cerrado con producto', serviceId: 'perfilado-cejas', paymentMethod: 'transfer',
            productSale: { paymentMethod: 'cash', items: [{ productId, quantity: 1 }] }
          }
        });
        expect(monthClosed.statusCode).toBe(409);
        expect(monthClosed.json().error.code).toBe('MONTH_CLOSED');
        expect(await world.prisma.attendance.findFirst({ where: { clientName: 'Pepa mes cerrado con producto' } })).toBeNull();
        expect(await world.prisma.productSale.count({ where: { clientName: 'Pepa mes cerrado con producto' } })).toBe(0);
        expect(await stockOf(world, productId)).toBe(2);
      } finally {
        if (previousMonth) {
          await world.prisma.monthlyClosure.update({
            where: { month },
            data: { confirmedAt: previousMonth.confirmedAt, confirmedById: previousMonth.confirmedById, reopenedAt: previousMonth.reopenedAt, reopenedById: previousMonth.reopenedById }
          });
        } else {
          await world.prisma.monthlyClosure.deleteMany({ where: { month } });
        }
        await world.cleanup();
      }
    });
  });
});
