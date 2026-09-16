/** Zona horaria configurada en Moodle (Administración del sitio → Ubicación).
 *  Las fechas de Moodle son segundos UTC: se formatean siempre en esta zona y
 *  nunca en la del navegador, o un curso que empieza a medianoche se mostraría
 *  un día antes. */
export const ZONA_HORARIA_MOODLE = "America/Bogota";

const FORMATO_PANTALLA = new Intl.DateTimeFormat("es-CO", {
  timeZone: ZONA_HORARIA_MOODLE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const FORMATO_PARTES = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONA_HORARIA_MOODLE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** En Moodle 0 significa «sin fecha», no el 1 de enero de 1970. */
export const tieneFecha = (marca: number) => marca > 0;

/** dd/mm/aaaa en la zona de Moodle, o null si no hay fecha. */
export function formatearFecha(marca: number): string | null {
  return tieneFecha(marca) ? FORMATO_PANTALLA.format(marca * 1000) : null;
}

/** AAAA-MM-DD en la zona de Moodle, o cadena vacía si no hay fecha. No usa
 *  toISOString(), que calcula el día en UTC. */
export function fechaIso(marca: number): string {
  if (!tieneFecha(marca)) return "";
  const partes = Object.fromEntries(
    FORMATO_PARTES.formatToParts(marca * 1000).map((parte) => [parte.type, parte.value]),
  );
  return `${partes.year}-${partes.month}-${partes.day}`;
}
