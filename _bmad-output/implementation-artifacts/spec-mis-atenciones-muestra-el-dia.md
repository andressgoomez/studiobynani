---
title: 'Mis atenciones muestra el día que se está mirando'
type: 'bugfix'
created: '2026-12-14'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Al mirar el día de una empleada, el detalle dice que hizo 11 clientas, pero Mis atenciones muestra otras, unas 6. Esa lista sale de las últimas 20 atenciones de quien está logueado, no del día ni de la empleada que se está mirando.

**Approach:** Mis atenciones del día seleccionado muestra las mismas clientas que el detalle de ese día y esa empleada, todas, incluidas las ventas de producto sueltas. Editar, cancelar y agregar productos sigue valiendo solo para los registros de quien está logueado. Si se mira a otra empleada, el título nombra a esa empleada.

</frozen-after-approval>

## Review Triage Log

- Cancelled sueltas en la lista y no en el detalle: low, rechazado. La tarjeta deja ver la venta cancelada; el detalle cuenta el trabajo hecho. Ocultarla sacaría un registro que la empleada todavía necesita.
- Ventas del día anterior que se quedan en pantalla: medium, corregido. La lista filtra por fecha, aborta el pedido viejo y no aplica una respuesta si ya se cambió el día o la empleada.
- Un guardado lento pisa el día al que se pasó: medium, corregido. Si la fecha o la empleada cambiaron, esa respuesta se descarta.
- Fecha vacía o inválida vuelve a las últimas 20: low, rechazado. El control es un input de fecha; vaciarlo no es el uso normal, y antes también se leía sin filtro.
- El rango del día deja afuera el último milisegundo: low, rechazado. Es la misma ventana que ya usaban las ventas. Un alta real no cae en ese instante.
- El test no cazaba un tope de 20: low, corregido. Ahora crea 21 atenciones de ese día y exige que vuelvan todas.
- Textos en voz de “tus atenciones” con el título de otra empleada: low, corregido. Quedó “Cargando atenciones…” y “No se pudieron cargar las atenciones.”
- Pedido con una empleada y pantalla con otra si ya no está en el resumen: low, corregido. Si desaparece del resumen, vuelve a la sesión.
- “Entregar a NANI” oculto en el día de otra: medium, corregido. Se muestra cuando la tarjeta no es de quien está logueado. Editar sigue cerrado.
- Error de productos que no se limpia, y el de servicios marcando la lista: low, corregido en lo que este cambio mezcló. Un éxito limpia el error y la carga de servicios ya no marca la lista del día.
- Prop `attendances` sin uso: low, corregido. Se quitó.

## Implementation Notes

- La lista de Mis atenciones pedía las últimas 20 atenciones de la sesión, sin fecha ni empleada. El detalle del día sí trae todas las de esa empleada. Por eso NANI veía 11 en el detalle de Lula y otras en la lista.
- `GET /attendances/recent` y `GET /product-sales/recent` aceptan `date` y `employeeId`. Con fecha devuelven el día completo de esa persona. Sin fecha se mantiene el tope anterior. Una empleada no puede pedir el día de otra.
- La pantalla pide el día y la empleada que se está mirando. El título pasa a «Atenciones de Lula» cuando no es la propia. Editar, cancelar y agregar productos quedan solo en los registros de quien inició sesión.
- El rango del día usa la misma ventana de Argentina (`-03:00`) que las ventas.
- Una respuesta vieja no pisa el día o la empleada que ya se está mirando. Las ventas también se filtran por esa fecha. Si la empleada elegida ya no está en el resumen, la pantalla vuelve a la propia.
- Al mirar a otra empleada, la tarjeta muestra «Entregar a NANI». Editar sigue cerrado.
