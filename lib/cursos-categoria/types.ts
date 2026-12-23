/** Por encima de este número de cursos el conteo no arranca solo: lo lanza el
 *  operador, sabiendo cuántas consultas va a hacer contra Moodle. */
export const MAX_CURSOS_CONTEO_AUTOMATICO = 100;

/** Estado del conteo de matrículas de un curso.
 *  - sin-contar: aún no se ha pedido (categorías grandes, antes de lanzarlo).
 *  - pendiente: en cola o en vuelo. */
export type EstadoConteo =
  | { estado: "sin-contar" }
  | { estado: "pendiente" }
  | { estado: "ok"; total: number }
  | { estado: "error"; mensaje: string };

export const SIN_CONTAR: EstadoConteo = { estado: "sin-contar" };

export interface ResumenConteo {
  totalMatriculas: number;
  pendientes: number;
  fallidos: number;
  sinContar: number;
}

export function resumirConteos(
  courseIds: readonly number[],
  conteos: ReadonlyMap<number, EstadoConteo>,
): ResumenConteo {
  const resumen: ResumenConteo = { totalMatriculas: 0, pendientes: 0, fallidos: 0, sinContar: 0 };

  for (const id of courseIds) {
    const conteo = conteos.get(id) ?? SIN_CONTAR;
    if (conteo.estado === "ok") resumen.totalMatriculas += conteo.total;
    else if (conteo.estado === "pendiente") resumen.pendientes += 1;
    else if (conteo.estado === "error") resumen.fallidos += 1;
    else resumen.sinContar += 1;
  }
  return resumen;
}
