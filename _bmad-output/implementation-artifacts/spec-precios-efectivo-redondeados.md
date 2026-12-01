---
title: 'Efectivo redondeado de cejas y combos'
type: 'feature'
created: '2026-11-30'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Con el aumento, el 10% exacto de varios servicios de cejas no cae en el importe que el estudio cobra en efectivo. El catálogo de transferencia ya quedó editado desde el frente. El código solo redondeaba perfilado, Combo Ideal y Combo Perfecto, y con topes viejos.

**Approach:** Esos ocho servicios cobran en efectivo el importe redondo que pasó NANI. La transferencia sigue siendo el precio del catálogo. Comisión y entrega a NANI salen de ese efectivo. Si el catálogo baja del efectivo, no hay descuento. Las atenciones ya guardadas no se reescriben. Maquillaje, LEDIS y la seña siguen sin ese descuento.

</frozen-after-approval>

## Implementation Notes

- El efectivo queda en `symbolicCashFinalCents`: perfilado y laminado $22.000, Lash Lifting $34.000, Perfi + tinte $31.000, combo laminado + lifting $42.000, Combo Full Cejas $38.000, Combo Ideal $46.000, Combo Perfecto $55.000.
- La transferencia de esos ocho quedó en el seed y en esta base como en la captura: $24.500, $24.500, $38.000, $34.000, $46.500, $42.500, $51.000 y $61.000. El arranque no pisa un precio que NANI haya editado.
- Los nombres del catálogo siguen diciendo «10%». El importe que se cobra es el redondo.
- `npm test`: 48 pruebas ok. Después de sumar los topes de los cinco servicios nuevos, `tests/api/attendances.test.ts` volvió a pasar.

## Review Triage Log

- Spec todavía en borrador y sin ids — se completa al cerrar. Las specs viejas de perfilado, Combo Ideal y Combo Perfecto quedan como historia de esos cambios; la lista vigente es `financial-rules.md`.
- Editar dentro de la ventana recalcula — es el comportamiento de siempre. Se anotó en las reglas. Una atención que no se toca conserva el snapshot; no hace falta otra prueba de lectura.
- El seed no reescribe el catálogo existente — es a propósito: el arranque conserva lo que NANI editó. Esta base se alineó con la captura.
- Los cinco servicios nuevos solo afirmaban descuento y final — se agregaron transferencia, comisión, entrega, LEDIS sin descuento, catálogo bajo el tope y catálogo por encima.
- Los nombres siguen anunciando 10% — se dejan. El estudio ya los ve así y el efectivo no es una columna del catálogo.
- Maquillaje, prueba de maquillaje y los precios de LEDIS del documento no coinciden con el catálogo — ya diferían antes de este cambio. No se reescribieron sin una lista nueva.
- La clave es el id del servicio, no el nombre visible — `perfi-tinte` y `combo-laminado-lifting` son los ids que ya usa el catálogo.
