// Todo `idnumber` de este módulo es `string`. Ver lib/numero-id/valor.ts.

/** Límites por petición, compartidos por las rutas y el cliente que las trocea. */
export const MAX_VALORES_POR_COMPROBACION = 50;
export const MAX_CAMBIOS_POR_APLICACION = 25;

/** Campos del curso que este módulo puede escribir. Moodle exige que ambos sean
 *  únicos; el nombre corto, además, no puede quedar vacío. */
export type Campo = "idnumber" | "shortname";

export const CAMPOS: readonly Campo[] = ["idnumber", "shortname"];

export const NOMBRE_CAMPO: Record<Campo, string> = { idnumber: "Número ID", shortname: "nombre corto" };

export type ValoresCurso = Record<Campo, string>;

// ── Comprobación de valores ocupados ─────────────────────────────────────────

export interface CursoOcupante {
  id: number;
  shortname: string;
  fullname: string;
  idnumber: string;
}

export interface ValorPorComprobar {
  campo: Campo;
  valor: string;
}

export interface ResultadoComprobacion {
  valor: string;
  ocupantes: CursoOcupante[];
  error?: string;
}

export interface ComprobarResponse {
  resultados: ResultadoComprobacion[];
}

// ── Aplicación ───────────────────────────────────────────────────────────────

/** Solo lleva los campos que cambian. */
export interface CambioCurso extends Partial<ValoresCurso> {
  courseId: number;
}

/** Por qué no se aplicó un cambio.
 *  - permisos: al token le falta capacidad o la función no está en el servicio.
 *  - ocupado: Moodle rechazó el valor porque ya lo tiene otro curso.
 *  - moodle: cualquier otro rechazo de Moodle, con su mensaje crudo.
 *  - no-verificado: no hubo rechazo, pero la relectura no confirmó el valor.
 *  - bloqueado: la previsualización lo excluyó por un conflicto.
 *  - dependencia: su valor lo sigue teniendo un curso que no se pudo cambiar. */
export type MotivoFallo =
  | "permisos"
  | "ocupado"
  | "moodle"
  | "no-verificado"
  | "bloqueado"
  | "dependencia";

/** Lo que devuelve el servidor por cada curso escrito. */
export interface ResultadoAplicacion {
  courseId: number;
  /** Valores releídos de Moodle tras escribir; null si no se pudo releer. */
  verificado: ValoresCurso | null;
  estado: "aplicado" | "error";
  motivo?: MotivoFallo;
  /** Mensaje crudo de Moodle o explicación de la verificación. */
  detalle?: string;
}

export interface AplicarResponse {
  resultados: ResultadoAplicacion[];
}

/** Una línea del resultado de la ejecución y del CSV. */
export interface ResultadoCurso {
  courseId: number;
  fullname: string;
  anterior: ValoresCurso;
  esperado: ValoresCurso;
  verificado: ValoresCurso | null;
  estado: "aplicado" | "omitido" | "error";
  motivo?: MotivoFallo;
  detalle?: string;
}
