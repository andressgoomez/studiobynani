# Reglas financieras y catálogo inicial

## Empleadas

- NANI conserva el 100% del precio final de sus atenciones.
- LULA recibe el 70%; entrega a NANI el 30%.
- LOLA recibe el 60%; entrega a NANI el 40%.
- LEDIS recibe el 70%; entrega a NANI el 30%.
- La comisión se calcula sobre el precio final cobrado.
- La persona que realiza la atención recibe directamente el pago de la clienta.

## Pago y descuentos

- El precio informado en el catálogo es el precio de transferencia.
- La clienta paga el total en efectivo o transferencia; no se permiten pagos combinados.
- Los servicios de NANI, LULA y LOLA que no sean de maquillaje tienen 10% de descuento en efectivo, salvo estos importes redondeados: perfilado de cejas y laminado de cejas ($22.000), Lash Lifting ($34.000), Perfi + tinte ($31.000), combo laminado sin perfilado + lifting ($42.000), Combo Full Cejas ($38.000), Combo Ideal ($46.000) y Combo Perfecto ($55.000).
- Los servicios de LEDIS no tienen descuento en efectivo.
- Los servicios de maquillaje no tienen descuento, incluyendo maquillaje social, maquillaje + perfilado y clase de automaquillaje.
- La seña cobra el importe que la empleada escribe en el momento. Ese importe es igual en efectivo y en transferencia, sin descuento. La base y el precio final son ese valor. No queda como saldo de otro turno.
- Canceladas y ausentes no generan cargo, comisión ni entrega a NANI.

## Catálogo y precios informados

Los precios son configurables y cada atención conserva el precio aplicado. Editarla dentro de la ventana recalcula con estas reglas. Una atención que no se edita, o un día o mes ya cerrado, conserva el importe guardado. Los siguientes son los valores actuales de transferencia informados:

### Servicios de NANI, LULA y LOLA

- Perfilado de cejas — $24.500 por transferencia; $22.000 en efectivo (el 10% es simbólico, no $22.050) — 30 minutos.
- Lash Lifting — $38.000 por transferencia; $34.000 en efectivo (el 10% es simbólico, no $34.200) — 1 hora.
- Combo Ideal (perfilado de cejas + lash lifting, con o sin tinte) — $51.000 por transferencia; $46.000 en efectivo (el 10% es simbólico, no $45.900) — 1 hora 30 minutos.
- Combo Perfecto x3 (perfilado, laminado + lash lifting, con o sin tinte) — $61.000 por transferencia; $55.000 en efectivo (el 10% es simbólico, no $54.900) — 1 hora 30 minutos.
- Combo Full Cejas (perfilado + laminado y nutrición) — $42.500 por transferencia; $38.000 en efectivo (el 10% es simbólico, no $38.250) — 1 hora.
- Combo laminado de cejas sin perfilado + lifting con tinte — $46.500 por transferencia; $42.000 en efectivo (el 10% es simbólico, no $41.850) — 1 hora.
- Laminado de cejas — $24.500 por transferencia; $22.000 en efectivo (el 10% es simbólico, no $22.050) — 30 minutos.
- Perfi + tinte — $34.000 por transferencia; $31.000 en efectivo (el 10% es simbólico, no $30.600) — 45 minutos.
- Maquillaje social — $100.000 — 1 hora.
- Maquillaje + perfilado de cejas — $120.000 — 1 hora 30 minutos.
- Clase de automaquillaje — $70.000 — 2 horas 30 minutos.

### Servicios de LEDIS

- Limpieza profunda + extracciones — $38.000 — 1 hora 15 minutos.
- Limpieza facial profunda + masajes faciales — $40.000 — 1 hora 15 minutos.
- Limpieza facial + dermaplaning — $45.000 — 1 hora 20 minutos.
- Limpieza facial + drenaje linfático — $40.000 — 1 hora 15 minutos.
- Peeling enzimático — $48.000 — 1 hora 15 minutos.
- Peeling químico — $48.000 — 1 hora 15 minutos.
- Dermapen Glow con activos concentrados — $49.000 — 1 hora 30 minutos.
- Dermapen Premium con exosomas — $59.000 — 1 hora 30 minutos.
- Hydra Lips con Dermapen — $35.000 — 45 minutos.
- Sesión recuperación capilar (Dermapen capilar) — $65.000 — 1 hora 30 minutos.
- Experiencia Skincare: educación cutánea y skincare — $45.000 — 1 hora.

### Seña

- Seña — el precio de catálogo es $0. El cobro es el importe escrito en la atención, en pesos, guardado en centavos y mayor a cero. Va sola: no se mezcla con otro servicio.

## Fórmulas de liquidación

- `precioFinal = importeEscrito` para la seña, en efectivo y en transferencia. El descuento es 0 y la base es ese mismo importe. La comisión sale de ese precio final.
- `precioFinal = precioTransferencia` cuando el medio de pago es transferencia.
- `precioFinal = min(precioTransferencia, 22000)` para Perfilado de cejas y Laminado de cejas en efectivo. Con el precio actual se descuentan $2.500 y se cobra $22.000. Si el catálogo baja de $22.000, no hay descuento.
- `precioFinal = min(precioTransferencia, 34000)` para Lash Lifting en efectivo. Con el precio actual se descuentan $4.000 y se cobra $34.000. Si el catálogo baja de $34.000, no hay descuento.
- `precioFinal = min(precioTransferencia, 31000)` para Perfi + tinte en efectivo. Con el precio actual se descuentan $3.000 y se cobra $31.000. Si el catálogo baja de $31.000, no hay descuento.
- `precioFinal = min(precioTransferencia, 42000)` para el combo laminado sin perfilado + lifting en efectivo. Con el precio actual se descuentan $4.500 y se cobra $42.000. Si el catálogo baja de $42.000, no hay descuento.
- `precioFinal = min(precioTransferencia, 38000)` para Combo Full Cejas en efectivo. Con el precio actual se descuentan $4.500 y se cobra $38.000. Si el catálogo baja de $38.000, no hay descuento.
- `precioFinal = min(precioTransferencia, 46000)` para Combo Ideal en efectivo. Con el precio actual se descuentan $5.000 y se cobra $46.000. Si el catálogo baja de $46.000, no hay descuento.
- `precioFinal = min(precioTransferencia, 55000)` para Combo Perfecto en efectivo. Con el precio actual se descuentan $6.000 y se cobra $55.000. Si el catálogo baja de $55.000, no hay descuento.
- `precioFinal = precioTransferencia * 0,90` para el resto de los servicios que corresponden descuento en efectivo.
- `comisionEmpleada = precioFinal * porcentajeEmpleada`.
- `entregaANani = precioFinal - comisionEmpleada` para LULA, LOLA y LEDIS.
- `entregaANani = 0` para NANI.
- Los resultados se redondean en centavos enteros y se guardan como snapshot de la atención.
