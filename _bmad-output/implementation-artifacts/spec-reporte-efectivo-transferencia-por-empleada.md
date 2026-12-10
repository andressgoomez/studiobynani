---
title: 'Efectivo y transferencia por empleada en reportes'
type: 'feature'
created: '2026-12-10'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** En Reportes, cada empleada muestra cuánto facturó en el período y cuánto tiene que entregar a Nani, pero no se ve cuánto de esa facturación fue en efectivo y cuánto por transferencia.

**Approach:** En la tarjeta de cada empleada del período, mostrar además el facturado en efectivo y el facturado por transferencia, con la misma base que el total ya visible.

</frozen-after-approval>

## Implementation Notes

- El corte es solo de atenciones `performed`. Efectivo + transferencia tiene que igualar `totalCents` de esa tarjeta. No sumar ventas de productos: el reporte de período no las incluye en «Facturado».
- No partir «Entregar a NANI» por medio de pago. No agregar el corte al total del estudio ni a «Servicios más realizados».
- `apps/api/src/app.ts` `GET /api/v1/admin/reports`: se suman `cashCents` y `transferCents` junto con el facturado, solo en atenciones realizadas. Un medio que no sea efectivo cae en transferencia, igual que el resumen diario.
- `apps/web/src/main.tsx`: la tarjeta muestra Efectivo y Transferencia en `<span>` gris, entre Facturado y Entregar a NANI.
- Test: `tests/api/reports-payment-split.test.ts` cubre efectivo, transferencia, cancelada que no suma, y una venta de producto que no entra. Pasó.
- Verificado en el navegador con noviembre 2026: LULA facturó $535.864,15, efectivo $124.000, transferencia $411.864,15, entregar a NANI $160.759,21. Efectivo + transferencia = facturado.
- El test usa el 2099-06-15 para no pisar atenciones reales del estudio.

## Review Triage Log

- El total del encabezado suma también canceladas y ausentes, y el test no lo afirma — false. `calculateAttendanceAmounts` deja en cero toda atención que no está realizada, y en la base actual no hay ninguna cancelada o ausente con importe. El encabezado y las tarjetas coinciden en los datos que el sistema puede guardar.
- Efectivo y transferencia del período no incluyen ventas de productos, a diferencia del resumen del día — false. El facturado de esta tarjeta es solo de atenciones. El corte tiene que sumar ese mismo número. La venta de prueba queda afuera: el efectivo esperado es 2.200.000 y no 2.700.000.
- No hay un efectivo y una transferencia del estudio entero — false. El pedido es por empleada. El encabezado se dejó como estaba.
- Un medio de pago que no sea efectivo entra en transferencia — false. El alta solo acepta efectivo o transferencia, y el resumen del día ya usa la misma rama.
- Las dos líneas grises pueden leerse como plata a entregar — false. Quedan debajo de Facturado, en gris, y Entregar a NANI sigue en rojo. En la pantalla se leen como el desglose del facturado.
- El test depende de la base real y de una fecha fija; no prueba el borde del día, otra empleada ni la pantalla — low, no vale ampliarlo. Se movió la fecha a 2099-06-15, que está vacía, para que una atención histórica no lo haga fallar. El resto sería cobertura nueva.
