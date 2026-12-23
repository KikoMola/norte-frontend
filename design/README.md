# Diseño

Norte se dibuja como una señal del Camino del Norte: tinta sobre piedra y una sola flecha amarilla que dice «estás aquí».

## La idea en tres reglas

1. **La interfaz es neutra.** Marco de piedra, hoja blanca continua, texto y acción principal en tinta. Los colores
   verde, ámbar, rojo y azul hablan solo del estado de los datos (cobrada, vencida…), siempre junto a un texto.
2. **El amarillo (`mark`) significa «estás aquí» y nada más**: la sección abierta, la pestaña activa, el día de hoy, el
   mes en curso, la etapa de una oportunidad. No es un color de botones ni de adorno. Fuera de la aplicación (logo,
   icono y pantalla de acceso) es la marca.
3. **La jerarquía la dan la tipografía y los filetes, no las cajas.** Cada sección empieza con un filete de tinta y un
   título. Solo llevan caja los documentos (la factura emitida), las tarjetas que se arrastran y lo que flota.

## Tokens (`src/styles/tokens.css`)

- **Color**, en claro y oscuro (`data-theme`): superficies `bg` (marco), `surface` (hoja), `surface-2`, `surface-3`;
  tinta `text`, `text-2`, `text-3`; `border` y `border-strong`; acción `accent`, `accent-hover`, `on-accent`,
  `accent-soft`, `accent-text`; marca `mark`, `mark-soft`, `on-mark`; estados `ok`, `warn`, `err`, `info`, `neu` con su
  fondo `-bg`. Las combinaciones en uso cumplen contraste WCAG AA.
- **Tipografía**: Archivo Variable, autoalojada con @fontsource. El texto va a su anchura normal; títulos y cifras
  importantes se ensanchan con la utilidad `wide`, como la rotulación de una señal. Cifras tabulares con `num`.
- **Escala**: `display` 40/44, `figure` 28/34, `h1` 24/30, `h2` 19/26, `h3` 15/22, `body` 14/20, `small` 13/18,
  `micro` 12/16.
- **Radios**: 3 px en insignias y casillas, 6 px en controles, 10 px en superficies flotantes y documentos.
- **Sombra** solo en lo que flota (diálogos, listas, avisos).
- **Medidas**: controles de 40 px y 32 px dentro de tablas; filas de 48 px; barra lateral de 232 px y 64 px contraída.

## Patrones de pantalla

- **Marco**: en escritorio no hay barra superior; marca, buscador (Ctrl K), secciones y cuenta van en la barra lateral.
  Por debajo de 900 px hay una barra superior y la navegación pasa a un cajón.
- **Cabecera de página** (`app-page-header`): se queda fija al desplazar, con las acciones a mano. Una sola acción
  principal por pantalla.
- **Listados** (`app-data-table`): sin caja, con las cifras a la derecha. Hasta cuatro filtros excluyentes van en un
  control segmentado (`app-segmented`), a la vista; con más, `app-select`. Por debajo de 700 px las columnas `secondary`
  se pliegan como segunda línea de la anterior: no se oculta ningún dato.
- **Formularios**: secciones `app-panel split`, con el título a la izquierda y los campos a la derecha. Las acciones
  (`app-form-actions`) quedan fijas abajo, a la izquierda y con la principal primero.
- **Factura emitida**: el documento a la izquierda; el cobro, sus movimientos y el registro a la derecha.
- **Oportunidad**: el recorrido por etapas (`app-steps`), las cifras clave (`app-figures`) y después los datos.
- **Comparar categorías**: barras horizontales con la cifra escrita (`app-bar-list`). El gráfico de columnas se reserva
  para la evolución en el tiempo.

## Fuera de este repositorio

La página donde se escribe la contraseña no es de Angular: la sirve Keycloak con su propio tema, en norte-backend.
