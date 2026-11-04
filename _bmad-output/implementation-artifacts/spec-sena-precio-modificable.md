---
title: 'Seña con precio modificable'
type: 'feature'
created: '2026-11-03'
status: 'done'
route: 'dispatch'
baseline_commit: '117b90c565c3a65c60757b6bf31ac766baa2d9cc'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/specs/spec-studiobynani/financial-rules.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Una atención cobra el precio del catálogo y no se puede cambiar. Hace falta anotar una seña con la clienta, el medio de pago y el importe que la empleada escribe en ese momento.

**Approach:** Seña es un servicio activo para todas las usuarias activas, incluidas las que se creen después. Va sola: al elegirla se destildan los demás servicios. En una atención nueva se anota la clienta, se elige Seña, transferencia o efectivo, y en el lugar del estado se escribe el valor. Ese valor es el cobro, igual en los dos medios, sin descuento. Se guarda como realizada. Comisión y entrega a NANI usan los porcentajes de siempre sobre ese importe. No queda como saldo de otro turno. El resto de los servicios y las atenciones ya guardadas siguen igual.

## Boundaries & Constraints

**Always:**
- Id `sena`, nombre visible `Seña`.
- Habilitada para NANI, LULA, LOLA, LEDIS y para cada empleada nueva.
- El valor se escribe en pesos y se guarda en centavos. Tiene que ser mayor a cero.
- Efectivo y transferencia guardan el mismo importe. Descuento 0. Base y final son el valor escrito.
- La seña no se mezcla con otro servicio. Si el pedido trae `sena` junto con otro id, se rechaza.
- Comisión de quien carga: NANI 100%, LULA 70%, LOLA 60%, LEDIS 70%.
- Al editar, un valor nuevo reemplaza al anterior. Si no se manda, se conserva el guardado.
- Un importe enviado con un servicio que no es `sena` se ignora.

**Never:**
- Convertir la seña en saldo de un turno posterior.
- Dejar que otro servicio cobre un precio libre.
- Reescribir atenciones guardadas, ni el efectivo de perfilado, Combo Ideal, Combo Perfecto, maquillaje o LEDIS.
- Agregar una columna: el importe vive en las columnas de dinero que la atención ya tiene.
- Al arrancar, reasignar servicios que no sean `sena`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Seña disponible | Empleada activa abre una atención nueva | `Seña` aparece en sus servicios | N/A |
| Valor usable | Clienta, solo `sena`, efectivo o transferencia, importe mayor a cero | Guardada realizada; base y final iguales al valor escrito, descuento 0, en los dos medios; comisión y entrega según su porcentaje | N/A |
| Mezclada | `sena` junto con otro servicio | No se guarda | Pide dejar solo la seña |
| Sin valor | `sena` con importe vacío, cero o negativo | No se guarda | Pide un valor mayor a cero |
| Otro servicio | Importe junto con un servicio que no es `sena` | Cobra el catálogo | El importe se ignora |
| Edición | Seña guardada, dentro de la ventana | El valor nuevo recalcula comisión y entrega | Sin valor nuevo, queda el guardado |
| Histórico | Atenciones anteriores | Sus importes no cambian | N/A |

</frozen-after-approval>

## Code Map

- `packages/domain/src/index.ts` -- `INITIAL_SERVICES` (~41), `calculateAttendanceAmounts` (~260). El importe de `sena` reemplaza su base. No tocar `symbolicCashFinalCents` ni el 10% ajeno.
- `packages/contracts/src/index.ts` -- Alta (~90) y edición (~98): importe opcional.
- `apps/api/src/app.ts` -- `onReady` (~147) no conecta empleadas: conectar `sena` solo si no tiene ninguna. `POST /admin/employees` (~1360) también. Quote (~425), alta (~457) y `PATCH` (~1260) ignoran importes del body.
- `apps/web/src/main.tsx` -- Formulario (~1089), `saveAttendance` (~993) y `AttendanceEditModal` (~1347). El selector muestra el precio de catálogo.
- `tests/api/attendances.test.ts` -- Un `finalAmountCents` mandado se descarta. Eso sigue para todo id que no sea `sena`.
- `tests/api/start-real-db.test.ts` (~140) -- 23 servicios; el arranque no pisa asignaciones ajenas. `applyRealStart` no asigna gente. El conteo pasa a 24.
- `_bmad-output/specs/spec-studiobynani/financial-rules.md` -- Anotar que la seña cobra el importe escrito, igual en efectivo y en transferencia.

## Tasks & Acceptance

**Execution:**
- [x] `packages/domain/src/index.ts` -- Agregar `sena` (activa, precio de catálogo 0, duración 0, categoría `Seña`) y usar el importe escrito como base y final, con descuento 0, antes de la comisión -- hoy no hay precio libre
- [x] `packages/contracts/src/index.ts` -- Importe opcional en alta, edición y cotización -- el formulario tiene que mandarlo
- [x] `apps/api/src/app.ts` -- Exigir importe si el servicio es `sena`, rechazar si viene mezclada, ignorar el importe en otros servicios; cotizar, guardar y editar con ese importe; conectar `sena` al arrancar solo si no tiene asignadas, y al crear una empleada -- la base actual no la muestra
- [x] `apps/web/src/main.tsx` -- Al elegir Seña, dejar solo ese servicio, ocultar el estado y mostrar el valor; igual en la edición; el selector no muestra precio de lista; el resumen usa la cotización -- el estado ocupa ese lugar
- [x] `tests/api/attendances.test.ts` -- Cubrir el mismo importe en efectivo y transferencia, vacío o cero, seña mezclada, importe ignorado en otro servicio, edición que cambia y edición que conserva, seña visible para una empleada -- el alta descarta cualquier importe
- [x] `tests/api/start-real-db.test.ts` -- Esperar 24 servicios y mantener que el arranque no pisa otras asignaciones -- `sena` suma uno
- [x] `_bmad-output/specs/spec-studiobynani/financial-rules.md` -- Documentar que la seña cobra el importe escrito, sin descuento, en efectivo y en transferencia -- es la lista que leen los próximos cambios

**Acceptance Criteria:**
- Given una empleada activa, when abre una atención nueva, then puede elegir Seña y guardar la clienta, el medio de pago y el valor.
- Given atenciones ya guardadas de otros servicios, when existe la seña, then esos importes siguen iguales.

## Implementation Notes

- El importe viaja como `amountCents`. En la seña, base y final son ese valor y el descuento queda en 0. La comisión se calcula después, con el porcentaje de siempre.
- Al editar, si no viene `amountCents`, se conservan los importes guardados. Si viene un valor nuevo, se recalculan comisión y entrega. Cero o negativo se rechaza y no pisa lo guardado.
- `npm test`: 47 pruebas pasaron, incluida `cobra la seña con el importe escrito y deja igual el resto`.

## Spec Change Log

## Review Triage Log

- high — `apps/web/src/main.tsx` `pesosToCents`: `Number("15.000")` vale 15, así que una seña escrita como en pantalla queda en $15. El payload manda esos centavos y la API los guarda.
- medium — `calculateAttendanceAmounts`: un id que no es nani, lula, lola o ledis deja la comisión en NaN y el alta falla. El mapa de porcentajes ya era así para cualquier servicio; esta historia solo les habilita la seña. El encargo nombra solo esos cuatro porcentajes.
- low — `parseSenaAmount` redondea fracciones y no topea un entero de 32 bits. Una seña de todos los días no llega a ese tamaño, y el rechazo sería un guardia nuevo.
- low — El modal de edición no cotiza en vivo, deja Guardar habilitado con el campo vacío y muestra el valor sin separador de miles. El guardado igual recalcula, y el vacío lo rechaza la API.
- low — Cada tecla vacía la cotización hasta que vuelve el pedido. Es molestia breve, y un debounce suma estado.
- false — La seña no se puede cancelar ni dejar en cero. El encargo pide guardarla realizada y poner el valor en el lugar del estado. Cero ya se rechaza.
- low — El formulario del catálogo no guarda un precio 0 ni una duración 0, así que editar la fila Seña falla. En el uso de todos los días el importe se carga en la atención, no en esa fila.
- false — Desactivar Seña o destildarla para una persona no se revierte al arrancar. El arranque solo conecta cuando no queda nadie, y no reactiva servicios. Es el comportamiento pedido.
- low — Reactivar a alguien que estaba inactiva cuando Seña todavía no tenía asignadas no le conecta el servicio. El equipo actual está activo y una empleada nueva lo recibe al crearse.
- low — En las reglas, la fórmula de la seña convive con la de transferencia. La viñeta de la seña ya dice que el importe escrito gana en los dos medios.
- low — La auditoría de la atención no guarda `amountCents`. El importe queda en la fila de la atención, que es lo que ve el equipo.
- medium — El PATCH que mezcla seña con otro servicio no tiene prueba. El rechazo está en el alta; si se borra el del PATCH, la suite sigue en verde y la edición guardaría las dos.
- medium — No hay prueba de pasar una atención de otro servicio a seña sin importe, ni de seña a otro servicio sin importe. Esas ramas existen y la suite no las toca.
- medium — La cotización y el PATCH no prueban que una seña con estado cancelada o ausente siga realizada y con su importe. El alta sí lo prueba. Si se saca el forzado del PATCH, la plata sale del día.
- medium — El arranque no prueba que, si Seña ya tiene solo a Lula, no se le vuelvan a conectar las demás. Sin esa prueba, sacar la condición de “nadie asignado” no rompe la suite.
- medium — `pesosToCents` no corre en la suite. Los tests mandan centavos directo. Sacar el `* 100` dejaría `npm test` en verde y la pantalla guardaría mal.
- low — `toggleServiceIds` no tiene prueba. Si deja de limpiar la selección, el alta igual rechaza la mezcla. La suite no monta la pantalla.
- high — `15.000` y `15.000,50` en `pesosToCents`: el primero se cobra de menos y el segundo se rechaza. Es el mismo parseo de arriba.

## Verification

**Commands:**
- `npm test` -- expected: la suite pasa, con las pruebas de seña y 24 servicios

**Manual checks (if no CLI):**
- Con LULA y con LEDIS, cargar una seña en efectivo y otra en transferencia. Mirar el resumen antes de guardar y el total del día después.
