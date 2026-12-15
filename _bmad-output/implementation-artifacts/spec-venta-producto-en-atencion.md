---
title: 'Venta de producto en la atención'
type: 'feature'
created: '2026-12-14'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '7a0c25f1cabb80d18b7b1a6f6bd1746faf1273d0'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Para anotar un producto hay que salir de Atenciones, cambiar de tab y volver a escribir la clienta. Pasa también, aunque sea raro, cuando se lleva un producto y no se hace un servicio.

**Approach:** El check debajo de los servicios abre el buscador actual. Un guardado puede ser solo servicio, servicio más productos, o solo productos. Siguen siendo dos registros. En Mis atenciones el producto queda debajo de esa atención; sin servicio, la venta es una tarjeta propia.

## Boundaries & Constraints

**Always:**
- Reutilizar el alta, el stock, `productFinancials`, la comisión, la caja común y la entrega. No copiar esas fórmulas.
- La venta de ese guardado apunta a esa atención con `attendanceId`. No se agrupa por nombre. Una venta ya guardada, sin ese dato, sigue como tarjeta propia del día.
- Si hay servicio y productos, un fallo de stock o de validación no deja ninguno de los dos.
- El check permite varios productos y cantidad. Sin stock no se cargan. Cancelada y ausente no muestran el check. La seña sí.
- Editar, cancelar y devolver stock siguen la ventana de 24 horas, el cierre y la entrega ya enviada. En esa ventana, una atención realizada sin venta puede sumar una: el nombre se copia en ese momento y después cada registro se edita solo.
- NANI, en Productos, solo ve catálogo, stock y reposiciones. Las empleadas no ven el tab. Nadie registra la venta desde ahí.
- Los totales del resumen del día no se recalculan. NANI ve la línea de producto en el detalle de clientas de la empleada que está mirando.
- El servicio y la venta tienen cada uno su medio, efectivo o transferencia. Pueden coincidir o no. El selector del producto aparece con el check. Los productos de ese mismo guardado comparten ese medio. Solo servicio muestra el del servicio; solo producto, el de la venta.

**Never:**
- Meter la venta en la fila de la atención, ni cambiar Once, local, comisión, entrega, catálogo, reposiciones o el reporte mensual.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Solo servicio | Sin check | Una atención y ninguna venta | Igual que hoy |
| Servicio y productos | Realizada, con stock | Atención y venta con `attendanceId`. Baja el stock. Debajo: nombre, cantidad y total | Sin stock, no se guarda nada y el mensaje nombra el producto |
| Solo producto | Sin servicios y con cantidad | Solo la venta, sin `attendanceId`, como tarjeta del día | Sin cantidad, no se puede guardar |
| Cancelada o ausente | Esos estados | Sin check y sin venta | N/A |
| Misma clienta, dos visitas | La venta se cargó con la segunda | Cuelga solo de la segunda | N/A |
| Venta vieja | Sin `attendanceId` | Tarjeta propia del día | N/A |
| Agregar después | Realizada, sin venta, dentro de 24 h | Crea la venta ligada y baja el stock | Fuera de ventana, cierre o entrega enviada: se rechaza como hoy |
| Medios distintos | Servicio por transferencia y producto en efectivo | Cada registro guarda el suyo. El resumen suma cada plata en su medio | N/A |

</frozen-after-approval>

## Code Map

- `apps/web/src/main.tsx` — Nueva atención ~1122; `saveAttendance` ~1024 no guarda sin cotización. Mis atenciones ~1140. `saveProductSale` ~570 y el form ~1278 quedan al pie de Productos. Reutilizar `ProductSearchPicker` ~1298 y los modales ~1341–1377. No cambiar la cotización.
- `apps/api/src/app.ts` — `productFinancials` ~117. Alta de venta ~726, alta de atención ~488, listado ~711, resumen ~853 (no tocar sumas), cancelar ~832.
- `prisma/schema.prisma` — `ProductSale` ~167 sin atención. `attendanceId` opcional hacia `Attendance` ~48.
- `tests/api/once-common-box.test.ts` — Once a caja común; local, piso del 40 % de la ganancia.
- `tests/api/product-catalog.test.ts` — Stock y cancelación. Extender, no aflojar.
- `tests/api/attendances.test.ts` — Alta y rechazo sin servicio.
- `apps/web/src/styles.css` — Línea anidada bajo la tarjeta.

## Tasks & Acceptance

**Execution:**
- [x] `prisma/schema.prisma` -- `attendanceId` opcional, índice, relación y migración. -- La línea cuelga de esa atención, no del nombre.
- [x] `apps/api/src/app.ts` -- Aceptar el vínculo en el alta: empleada dueña, mismo día, realizada, una venta completada por atención. Alta combinada en una transacción. Incluir el id en el listado. -- Reutilizar stock y plata actuales.
- [x] `apps/web/src/main.tsx` -- Check, selector de medio del producto, picker, tres formas de guardar, línea anidada o tarjeta suelta, agregar dentro de la ventana, y sacar el alta de venta del tab Productos. -- Es el mostrador.
- [x] `apps/web/src/styles.css` -- Línea de producto debajo de la tarjeta. -- Se lee como parte de esa clienta.
- [x] `tests/api/attendances.test.ts` -- Solo servicio, combinado con rollback sin stock, solo producto, cancelada sin venta, atención ajena, venta vieja sin vínculo, y servicio por transferencia con producto en efectivo. -- Cubre la matriz.

**Acceptance Criteria:**
- Given una empleada, when mira el menú, then no tiene tab Productos.
- Given NANI en Productos, when entra, then ve catálogo, stock y reposiciones, y no ve «Registrar venta».
- Given el perfilado de Pepa por transferencia y un fortificador en efectivo, when abre Mis atenciones, then el fortificador está debajo de ese perfilado, cada uno con su medio, y la base tiene dos registros.
- Given Once o proveedor local, when la venta sale de Nueva atención, then comisión, caja común y entrega coinciden con `once-common-box.test.ts`.

## Implementation Notes

- El guardado con servicio y productos entra por `POST /api/v1/attendances` con `productSale` y persiste los dos registros en una transacción. Si no hay stock, no queda ninguno.
- Sumar una venta después manda `attendanceId` a `POST /api/v1/product-sales` y el servidor copia el nombre de la atención en ese momento. Solo producto no manda `attendanceId`.
- La empleada no ve el tab Productos. NANI, ahí, ve catálogo, stock y reposiciones.

## Spec Change Log

## Review Triage Log

- `low` rechazado — dos altas a la vez pueden pasar el `findFirst` de venta completada. En el mostrador el botón queda deshabilitado al guardar y el arreglo pide un índice parcial. No es el uso de todos los días.
- `low` rechazado — el cierre, la entrega enviada o un cambio de estado pueden colarse entre el control y el commit. La ventana es de una sola escritura y el arreglo mete ramas nuevas adentro de la transacción.
- `low` rechazado — una cantidad fraccionaria se descarta y el resto de la venta sigue. El mostrador solo manda enteros positivos.
- `false` — el mensaje de stock no se alcanza desde la pantalla. El servidor lo sigue devolviendo si el stock cambia entre la carga y el guardado, y el test de stock cero lo cubre. Sacar de la lista lo que no tiene stock es lo que pide el encargo.
- `low` parche — la validación devolvía «Revisá los datos ingresados» y no el texto del campo. El guardado ahora muestra el primer mensaje de `fields`.
- `false` — ocultar el check al pasar a cancelada o ausente, y dejar la venta si después se cancela la atención. Son dos registros y cada uno se edita por su lado.
- `low` rechazado — «Agregar productos» sigue visible con la entrega ya enviada y el servidor rechaza al guardar. El mensaje de error se muestra; saberlo antes pediría otro estado en la pantalla.
- `low` rechazado — una venta cuyo turno no está entre las últimas 20 atenciones se dibuja como tarjeta suelta. El tope de 20 ya estaba, y en un día normal del estudio no se llega.
- `low` parche — el detalle de clientas perdía el separador de todas las visitas. El borde se saca solo cuando la línea de producto va debajo, y esa línea cierra el grupo.
- `false` — la línea no repite «Entregar a NANI» ni la caja común. El encargo pide nombre, cantidad, total y medio; los totales del día no se recalculan. El segundo tab de la empleada es Entregas y esa pantalla ya es `display:block`; no se oculta.
- `low` parche — el schema no decía `onDelete: Restrict` y la migración sí. Quedan iguales para que una migración posterior no suelte el vínculo.
- `false` — editar una venta no copia la fórmula: también llama a `productFinancials`. El stock del edit suma de vuelta lo que esa venta ya había descontado.
- `medium` parche — faltaban pruebas del alta combinada con día o mes cerrado, de sumar una venta a una cancelada o ausente, de vender de nuevo después de cancelar, y de que la línea cuelga del id y no del nombre. Esas pruebas quedaron en la suite.
- `low` rechazado — el título sigue diciendo «Nueva atención» en una venta sola, y mirar otro día no muestra lo recién guardado. El guardado es de ahora, igual que la atención, y el botón ya dice «Guardar venta».
- `medium` parche — si el listado falla después de guardar, el error parecía que la venta no había entrado y se podía cargar otra. Ahora el aviso dice que se guardó y que el listado no se actualizó.
- `medium` parche — si las atenciones no cargan, las ventas sueltas desaparecían con ellas. Con ventas cargadas, el error se muestra y las tarjetas siguen.
- `false` — NANI ya no edita la venta de otra empleada desde Productos. Ese tab queda en catálogo, stock y reposiciones; la dueña de la venta edita y cancela la suya en Mis atenciones.
- `low` rechazado carried — dos altas a la vez pueden pasar el `findFirst` de venta completada. El código sigue igual: índice no único y control en memoria. No se vuelve a parchear.
- `low` diferido — dos ventas del último unidad leen el stock antes de insertar. Ese cálculo ya estaba en el alta de venta; esta historia lo reutiliza.
- `low` rechazado carried — el cierre, la entrega o el estado pueden cambiar entre el control y el commit. Sigue siendo una sola escritura de mostrador.
- `false` carried — cancelar o renombrar la atención no toca la venta ligada. El encargo deja los dos registros separados.
- `low` rechazado carried — una cantidad no entera se descarta y el resto sigue. El mostrador manda enteros.
- `false` — bajar la cantidad al stock cacheado no cobra de menos en silencio: el input es controlado y muestra el número ya limitado.
- `low` rechazado carried — si el turno no está entre las últimas 20, la venta se dibuja suelta. En un día del estudio no se llega a ese tope.
- `low` rechazado — si la venta quedó fuera de las últimas 50, «Agregar productos» sigue y el servidor responde que ya hay una venta. Hace falta un día con más de 50 ventas; el arreglo cambia el tope de listados.
- `false` carried — NANI no corrige la venta de otra empleada desde Productos. El tab quedó para catálogo y la dueña edita la suya.
- `low` diferido — el error de editar o cancelar queda detrás del modal. El modal ya tapaba ese aviso antes de mover la venta a Atenciones.
- `false` carried — la línea de producto no repite entrega a NANI ni caja común. El encargo pide nombre, cantidad, total y medio.
- `low` parche — el detalle de otra empleada dice «Atenciones» y el número también cuenta ventas sueltas.
- `low` rechazado carried — el título sigue en «Nueva atención» y otra fecha no muestra lo recién guardado. El guardado es de ahora.
- `false` — la cotización no suma el producto. Sigue siendo la del servicio; el total del producto está en su línea.
- `low` rechazado carried — «Agregar productos» no mira si la entrega ya se envió. El servidor lo rechaza y muestra el error.
- `low` rechazado — si uno de los tres listados falla, los otros igual se pisan y el aviso dice que ninguno se actualizó. Es una caída parcial, y el arreglo mete una guarda.
- `low` rechazado — un importe que no entra en 32 bits revienta el insert. Los precios del catálogo no llegan ahí, y el arreglo es un rechazo nuevo.
- `low` rechazado — si el día cambia entre el control y el insert, la venta puede caer en el día siguiente. Es el cruce de medianoche.
- `low` rechazado — si la auditoría falla después de guardar, el cliente ve error y un reintento duplica. La auditoría no falla en el uso diario, y el arreglo es un catch nuevo.
- `medium` parche — falta la prueba de que un servicio con un producto Once, después de una entrega enviada y recibida, deja esa entrega abierta.
- `medium` parche — falta la prueba de que una venta con `attendanceId` fuera de la lista igual se muestra suelta.
- `medium` parche — falta la prueba de que dos líneas del mismo producto en el alta combinada responden 400 y no guardan nada.
- `medium` parche — el formulario elige tres pedidos y ninguna prueba los fija. Si manda el endpoint equivocado, la suite de API sigue en verde.
- `medium` parche — `reset-demo-attendances` borra atenciones y la clave `ON DELETE RESTRICT` lo frena cuando hay una venta ligada.

## Design Notes

`attendanceId` evita colgar el producto del otro turno de la misma clienta. Sin esa columna, la venta vieja queda como tarjeta del día.

## Verification

**Commands:**
- `npm test` -- expected: suite en verde, con Once, stock y el alta combinada
- `npm run db:deploy` -- expected: migra `attendanceId` en la base local

**Manual checks (if no CLI):**
- Solo servicio, servicio más producto, y solo producto. La línea queda bajo esa atención, o como tarjeta propia. NANI repone sin «Registrar venta».
