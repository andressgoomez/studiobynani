# Trabajo diferido

- source_spec: `_bmad-output/implementation-artifacts/spec-1-1-acceso-por-usuario-y-pin.md`
  summary: Los botones de navegación de atenciones, resumen y cierre todavía son destinos visuales sin funcionalidad.
  evidence: La pantalla inicial renderiza los botones, pero las historias posteriores implementarán registro de atenciones, caja diaria y reportes.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-2-registrar-una-atencion-realizada.md`
  summary: Conectar el runtime de atenciones con SQLite mediante Prisma.
  evidence: Durante este preview las atenciones se mantienen en memoria; la migración SQLite existe, pero un reinicio del proceso todavía pierde los registros.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-5-registrar-cancelaciones-y-ausencias.md`
  summary: Agregar limitación de intentos y limpieza periódica de sesiones.
  evidence: La autenticación usa un mapa de sesiones en memoria sin rate limiting ni limpieza periódica; corresponde a la historia de acceso y no es causado por esta implementación.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-5-registrar-cancelaciones-y-ausencias.md`
  summary: Persistir sesiones y aplicar el secreto de sesión anunciado.
  evidence: Las sesiones se pierden al reiniciar el proceso y SESSION_SECRET no se consume; es infraestructura de autenticación fuera del alcance de esta historia.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-5-registrar-cancelaciones-y-ausencias.md`
  summary: Leer servicios administrados desde el repositorio persistente.
  evidence: El catálogo de atenciones sigue siendo el catálogo inicial en memoria; la administración de servicios pertenece a Epic 2.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-5-registrar-cancelaciones-y-ausencias.md`
  summary: Implementar el resumen administrativo real.
  evidence: El endpoint administrativo devuelve un placeholder y pertenece a historias posteriores de reportes.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-5-registrar-cancelaciones-y-ausencias.md`
  summary: Recuperar automáticamente la pantalla de acceso ante expiración de sesión.
  evidence: La UI conserva la pantalla autenticada cuando cotización o guardado reciben 401; es un comportamiento transversal de autenticación no requerido por esta historia.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-5-registrar-cancelaciones-y-ausencias.md`
  summary: Alinear PATCH con actualizaciones parciales.
  evidence: El endpoint PATCH exige todos los campos editables; la semántica general del endpoint pertenece a la historia de edición previa.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-5-registrar-cancelaciones-y-ausencias.md`
  summary: Agregar límites de longitud y tamaño a nombres de clientas.
  evidence: La API solo valida presencia del nombre; es una mejora general de validación no especificada para cancelaciones o ausencias.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-5-registrar-cancelaciones-y-ausencias.md`
  summary: Actualizar la documentación histórica que describe persistencia en memoria.
  evidence: Un spec anterior contradice la implementación Prisma actual; no es código ni documentación de esta historia.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-5-registrar-cancelaciones-y-ausencias.md`
  summary: Blindar la ventana de edición contra una carrera en el límite de 24 horas.
  evidence: La comprobación y actualización no están condicionadas en una única operación; requiere una decisión transversal sobre concurrencia.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-5-registrar-cancelaciones-y-ausencias.md`
  summary: Agregar una prueba explícita de expiración de sesión.
  evidence: No existe una regresión automatizada para expiresAt; corresponde al flujo de autenticación, no al registro de estados.

- source_spec: `_bmad-output/implementation-artifacts/spec-rechequeo-entregas-nani.md`
  summary: El cierre mensual compara y envía el mes como MM/YYYY.
  evidence: `formatDisplayMonth` convierte YYYY-MM a MM/YYYY y eso se usa en el control y en el POST; el reemplazo ya estaba en los cambios de pantalla previos a este rechequeo, y el spec no modifica cierres.

- source_spec: `_bmad-output/implementation-artifacts/spec-rechequeo-entregas-nani.md`
  summary: Registrar una venta de producto no respeta una entrega ya enviada.
  evidence: Editar y cancelar la venta devuelven 409 si hay `sentAt`; el alta no lo consulta. Es anterior al rechequeo.

- source_spec: `_bmad-output/implementation-artifacts/spec-rechequeo-entregas-nani.md`
  summary: Una empleada creada desde Equipo no aparece para iniciar sesión.
  evidence: `GET /api/v1/auth/users` sigue devolviendo `ACTIVE_USERS` y no las filas de la base.

- source_spec: `_bmad-output/implementation-artifacts/spec-rechequeo-entregas-nani.md`
  summary: Una base nueva no puede aplicar las migraciones de productos ni de entregas.
  evidence: Ninguna migración versionada crea `Product*` ni `DailyRemittance`; la de recibido solo agrega columnas sobre la tabla que ya existe en la base local.

- source_spec: `_bmad-output/implementation-artifacts/spec-rechequeo-entregas-nani.md`
  summary: El trabajo previo de productos y administración deja huecos de dinero, stock y formularios.
  evidence: Reportes sin productos, cancelar una venta borra las líneas, editar reprecios al costo actual, el modal de edición puede guardar una venta nueva, los errores de edición no se ven en el diálogo, un producto desactivado reaparece, el PATCH de producto acepta datos inválidos, Once suma el mismo importe a NANI y a caja común, el resumen no reparte la venta en efectivo o transferencia, un precio bajo el costo deja comisión negativa, una cantidad no entera se descarta, la ventana de 24 horas no avisa, y un servicio o producto inactivo no se puede quitar en la edición. Nada de eso lo introduce la confirmación de recibido.

- source_spec: `_bmad-output/implementation-artifacts/spec-rechequeo-entregas-nani.md`
  summary: Actividad muestra claves crudas de productos y de empleadas.
  evidence: El mapa de etiquetas no incluye esas acciones; las de recibido sí están. Viene del trabajo anterior.

- source_spec: `_bmad-output/implementation-artifacts/spec-rechequeo-entregas-nani.md`
  summary: El resumen del día de la empleada esconde importes y ya no lista el detalle por empleada.
  evidence: El CSS oculta los spans 3 y 6 del resumen, y el markup del detalle por empleada salió en los cambios de pantalla previos.

- source_spec: `_bmad-output/implementation-artifacts/spec-inicio-base-datos-reales.md`
  summary: El resto de la suite de API sigue asumiendo servicios ya habilitados y escribe en la base de la clienta.
  evidence: Tras dejar las habilitaciones vacías, esas pruebas dependen de filas previas. El spec prohíbe correrlas contra `prisma/data/studiobynani.sqlite`; el arnés compartido ya existía.

- source_spec: `_bmad-output/implementation-artifacts/spec-inicio-base-datos-reales.md`
  summary: Cada arranque reescribe nombre y rol de las cuatro usuarias.
  evidence: El upsert de `onReady` ya actualizaba `displayName` y `role` antes de este inicio.

- source_spec: `_bmad-output/implementation-artifacts/spec-inicio-base-datos-reales.md`
  summary: Un servicio nuevo creado por NANI queda habilitado para todas las usuarias activas.
  evidence: `POST /api/v1/admin/services` conecta `DEFAULT_USERS` activos y este cambio no tocó esa línea.

- source_spec: `_bmad-output/implementation-artifacts/spec-3-5-dejar-los-productos-once-en-la-caja-comun.md`
  summary: Editar una venta recalcula el destino con el origen actual del producto, no con el de la venta original.
  evidence: `PATCH /api/v1/product-sales/:id` ya llamaba a `productFinancials` con `product.supplierType` antes de este cambio. La línea no guarda el origen.

- source_spec: `_bmad-output/implementation-artifacts/spec-reordenar-servicios.md`
  summary: Si el guardado de un arrastre falla, la pantalla vuelve al orden anterior y no hay un test que lo ejecute.
  evidence: Ese retorno está solo en el manejador del navegador. `npm test` inyecta la API y no monta la pantalla.

- source_spec: `_bmad-output/implementation-artifacts/spec-precio-efectivo-combo-ideal.md`
  summary: La lista de precios de las reglas financieras no coincide con el catálogo en código para varios servicios que no son el Combo Ideal.
  evidence: `INITIAL_SERVICES` ya tenía otros importes y duraciones (maquillaje + perfilado, limpiezas, dermapen, Hydra Lips, maquillaje social) antes de este cambio. Esta modificación no los tocó.

- source_spec: `_bmad-output/implementation-artifacts/spec-precio-efectivo-combo-perfecto.md`
  summary: La lista de precios de las reglas sigue sin coincidir con el catálogo en código en servicios que no son el Combo Perfecto.
  evidence: Maquillaje social, maquillaje + perfilado y las limpiezas ya diferían entre `financial-rules.md` e `INITIAL_SERVICES` antes de fijar el efectivo del Combo Perfecto.

- source_spec: `_bmad-output/implementation-artifacts/spec-sena-precio-modificable.md`
  summary: Una empleada que no es NANI, LULA, LOLA ni LEDIS no tiene porcentaje, y guardar su seña calcula una comisión inválida.
  evidence: `commissionRates` ya cubría solo esos cuatro ids para cualquier servicio. El encargo no define otro porcentaje. Esta historia les asigna Seña, así que el alta de una empleada nueva puede fallar.

- source_spec: `_bmad-output/implementation-artifacts/spec-sena-precio-modificable.md`
  summary: No hay una prueba de que el selector deje sola a la seña al tildarla.
  evidence: `toggleServiceIds` vive en la pantalla y la suite no la monta. Si se mezclan dos servicios, el alta ya responde 400.

- source_spec: `_bmad-output/implementation-artifacts/spec-precios-efectivo-redondeados.md`
  summary: La lista de maquillaje, prueba de maquillaje y servicios de LEDIS en las reglas sigue distinta del catálogo.
  evidence: Esos precios y duraciones ya no coincidían antes de fijar el efectivo redondeado. La captura de este cambio no los incluía.

- source_spec: `_bmad-output/implementation-artifacts/spec-venta-producto-en-atencion.md`
  summary: Dos ventas simultáneas del último unidad pueden pasar las dos, porque el stock se calcula en memoria.
  evidence: El alta de venta ya restaba compras menos ítems vendidos sin bloquear la fila del producto. Esta historia reutiliza ese cálculo.

- source_spec: `_bmad-output/implementation-artifacts/spec-venta-producto-en-atencion.md`
  summary: Si editar o cancelar una venta falla, el aviso queda detrás del modal.
  evidence: El error se escribía en la página y el modal ya la tapaba antes de sacar «Registrar venta» del tab Productos.
