# Nereas Life

Una sola app para centralizar mi vida. Es una web instalable (PWA): se abre desde la pantalla de inicio del iPhone como una app y funciona sin conexión.

Los datos se guardan solo en el propio móvil (no hay servidor ni cuentas). Desde Ajustes se puede hacer una copia de seguridad en Archivos o iCloud Drive.

## Qué hace ahora

- **Inicio**: resumen del día, accesos rápidos, próximas citas, agua, ideas sueltas, menú de hoy, hábitos, pasos de la semana y objetivos del año.
- **Diario**: comidas con hora, fotos y cómo me han sentado; agua en owalas; suplementos y medicación; digestión (hinchazón, gases, deposiciones con escala de Bristol); sueño y estrés; gimnasio y pasos (se pueden pegar desde un atajo de Salud); hábitos; regla y síntomas; notas.
- **Patrones**: cruza lo que como con los días de molestias digestivas y otros factores (sueño, estrés, regla, cenar tarde, agua).
- **Agenda**: citas y recordatorios, con opción de añadirlos al calendario del iPhone para que avise.
- **Ciclo**: calendario, historial y estadísticas con todos los ciclos. Si son irregulares, la previsión es orientativa y no se muestra ventana fértil.
- **Menú y compra**: menú semanal (se puede pegar el texto del PDF) y lista de la compra que sale sola del menú.
- **Dinero, semana**: lo que te queda esta semana; los meses van de cobro a cobro (tope semanal que arrastra lo que sobra o falta y se reinicia al cobrar), en verde, amarillo o rojo; foto del ticket leída en el propio móvil (tienda, fecha, total y productos); contador de taxis.
- **Dinero, mes y ahorro**: transferencias con casilla de hecha, botes, ahorro previsto frente a real, viajes con presupuesto, lista de deseos con 48 horas de espera, avisos de cobros, contador de meses sin Klarna, resumen mensual y sugerencias.
- **Compra**: despensa, súper y precio de cada producto, total estimado, aviso si salen más de dos súpers, cerrar la compra apuntando el gasto, y comparación de precios entre súpers.
- **Dinero**: importar el extracto del banco (PDF con texto o CSV, se lee en el propio móvil) con categorías automáticas que aprenden de tus correcciones; gastos e ingresos, presupuesto por categorías, gastos fijos que se apuntan cada mes con un toque y metas de ahorro con cuánto apartar al mes. Moneda configurable, con equivalente en otra.
- **Mi año**: palabra del año, tablero de visión, objetivos por áreas y plan mensual.
- **Informe**: PDF del periodo elegido para compartir con la coach.
- **Ajustes**: suplementos y horas de aviso (se añaden al calendario del iPhone), agua, hábitos, ciclo, copia de seguridad e importación de reglas.

## Instalar en el iPhone

1. Abrir la web en Safari.
2. Botón de compartir → "Añadir a pantalla de inicio".

## Desarrollo

Sin herramientas de compilación: HTML, CSS y JavaScript (módulos). Para probar en local:

```bash
python3 -m http.server 8000
```

Al publicar cambios, sube `VERSION` en `sw.js` para que el móvil recoja la versión nueva.

## Ideas para siguientes módulos

- Contador de calorías y macros (con foto, usando IA; necesita un pequeño servidor)
- Ánimo y energía diarios
- Entrenos: rutinas, series y pesos
- Medidas y peso, fotos de progreso
- Diario personal y gratitud
