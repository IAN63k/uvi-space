import {
  avisosDeValor,
  claveDeUnicidad,
  excedeLongitud,
  normalizarValor,
  type AvisoValor,
} from "./valor";
import type { CursoDeCategoria } from "@/lib/moodle/types";

import {
  CAMPOS,
  type Campo,
  type CursoOcupante,
  type ResultadoComprobacion,
  type ValorPorComprobar,
} from "./types";

export type EstadoFila =
  | "sin-cambios"
  | "vacio"
  | "listo"
  | "duplicado"
  | "circular"
  | "ocupado"
  | "sin-comprobar"
  | "demasiado-largo"
  | "sin-nombre-corto";

/** Qué pasa con el Número ID. El nombre corto solo puede reemplazarse. */
export type AccionFila = "asignar" | "reemplazar" | "vaciar" | "ninguna";

/** Impiden ejecutar el lote hasta que se resuelvan. */
export const ESTADOS_BLOQUEANTES: ReadonlySet<EstadoFila> = new Set([
  "duplicado",
  "circular",
  "demasiado-largo",
  "sin-nombre-corto",
]);

/** Filas que no se van a escribir por un conflicto; se destacan en la tabla. */
export const ESTADOS_EN_CONFLICTO: ReadonlySet<EstadoFila> = new Set([
  ...ESTADOS_BLOQUEANTES,
  "ocupado",
  "sin-comprobar",
]);

export interface FilaEvaluada {
  curso: CursoDeCategoria;
  /** Valores propuestos ya normalizados. Sin edición, son los actuales tal cual. */
  propuesto: Record<Campo, string>;
  cambiaCampo: Record<Campo, boolean>;
  /** Cambia alguno de los dos campos. */
  cambia: boolean;
  seleccionada: boolean;
  accion: AccionFila;
  estado: EstadoFila;
  avisos: AvisoValor[];
  /** Tiene un Número ID que no coincide con el nombre corto: puede venir de una
   *  integración externa que empareja cursos por idnumber. */
  posibleDuenoExterno: boolean;
  /** Campo al que se refiere el estado cuando es un conflicto. */
  campoEnConflicto: Campo;
  /** Duplicado: filas con las que choca. Circular: filas de las que depende. */
  conflictoCon: number[];
  /** Cursos fuera de la tabla que ya tienen el valor propuesto. */
  ocupantes: CursoOcupante[];
  errorComprobacion?: string;
  /** Filas del lote que tienen hoy alguno de sus valores y deben soltarlo antes. */
  dependeDe: number[];
}

/** Texto escrito por curso en cada campo; sin entrada, el valor actual. */
export type Propuestas = Record<Campo, ReadonlyMap<number, string>>;

export const claveDeComprobacion = ({ campo, valor }: ValorPorComprobar) => `${campo}:${valor}`;

export interface EntradaLote {
  cursos: CursoDeCategoria[];
  propuestas: Propuestas;
  seleccion: ReadonlySet<number>;
  /** Por `claveDeComprobacion`. */
  comprobaciones: ReadonlyMap<string, ResultadoComprobacion>;
}

export interface Lote {
  filas: FilaEvaluada[];
  porId: ReadonlyMap<number, FilaEvaluada>;
  /** Filas que se escriben, en orden: cada nivel solo depende de los anteriores. */
  niveles: FilaEvaluada[][];
  cambios: number;
  sinCambios: number;
  bloqueados: number;
  vaciados: number;
  /** Cursos a escribir que cambian cada campo. */
  cambiosPorCampo: Record<Campo, number>;
  hayBloqueoDuro: boolean;
  /** Valores de filas a escribir que aún no se han comprobado contra Moodle. */
  valoresPorComprobar: ValorPorComprobar[];
  conteoPorEstado: Record<EstadoFila, number>;
}

export const esEjecutable = (fila: FilaEvaluada) => fila.seleccionada && fila.estado === "listo";

/** Lo que tendrá el curso al terminar: el propuesto solo si se va a escribir. */
const valorFinal = (fila: FilaEvaluada, campo: Campo) =>
  esEjecutable(fila) ? fila.propuesto[campo] : fila.curso[campo];

function accionDe(actual: string, propuesto: string): AccionFila {
  if (actual === propuesto) return "ninguna";
  if (propuesto === "") return "vaciar";
  return actual === "" ? "asignar" : "reemplazar";
}

/** La edición se normaliza; el valor actual se respeta tal como está en Moodle,
 *  para que un idnumber heredado con espacios no aparezca como cambio. */
export function propuestaDe(curso: CursoDeCategoria, propuestas: Propuestas, campo: Campo): string {
  const editado = propuestas[campo].get(curso.id);
  return editado === undefined ? curso[campo] : normalizarValor(editado);
}

function evaluarFila(curso: CursoDeCategoria, entrada: EntradaLote, idsEnTabla: ReadonlySet<number>): FilaEvaluada {
  const propuesto = {
    idnumber: propuestaDe(curso, entrada.propuestas, "idnumber"),
    shortname: propuestaDe(curso, entrada.propuestas, "shortname"),
  };
  const cambiaCampo = {
    idnumber: propuesto.idnumber !== curso.idnumber,
    shortname: propuesto.shortname !== curso.shortname,
  };
  const cambia = cambiaCampo.idnumber || cambiaCampo.shortname;
  const fila: FilaEvaluada = {
    curso,
    propuesto,
    cambiaCampo,
    cambia,
    seleccionada: entrada.seleccion.has(curso.id),
    accion: accionDe(curso.idnumber, propuesto.idnumber),
    estado: "listo",
    avisos: cambiaCampo.idnumber ? avisosDeValor(propuesto.idnumber) : [],
    posibleDuenoExterno: curso.idnumber !== "" && curso.idnumber !== curso.shortname,
    campoEnConflicto: "idnumber",
    conflictoCon: [],
    ocupantes: [],
    dependeDe: [],
  };

  if (!cambia) {
    fila.estado = curso.idnumber === "" ? "vacio" : "sin-cambios";
    return fila;
  }

  // Un curso se escribe entero o no se escribe: basta un campo en conflicto.
  const camposQueCambian = CAMPOS.filter((campo) => cambiaCampo[campo]);
  const enConflicto = (campo: Campo, estado: EstadoFila) => {
    fila.campoEnConflicto = campo;
    fila.estado = estado;
    return fila;
  };

  if (cambiaCampo.shortname && propuesto.shortname === "") return enConflicto("shortname", "sin-nombre-corto");
  for (const campo of camposQueCambian) {
    if (excedeLongitud(propuesto[campo], campo)) return enConflicto(campo, "demasiado-largo");
  }

  for (const campo of camposQueCambian) {
    // Vaciar no se comprueba: el vacío no está sujeto a unicidad.
    const valor = propuesto[campo];
    const comprobacion = valor === "" ? undefined : entrada.comprobaciones.get(claveDeComprobacion({ campo, valor }));
    if (comprobacion?.error) {
      fila.errorComprobacion = comprobacion.error;
      return enConflicto(campo, "sin-comprobar");
    }

    // Un ocupante que está en la tabla se resuelve dentro del lote (duplicado o cadena).
    fila.ocupantes = (comprobacion?.ocupantes ?? []).filter((ocupante) => !idsEnTabla.has(ocupante.id));
    if (fila.ocupantes.length > 0) return enConflicto(campo, "ocupado");
  }
  return fila;
}

/** Marca las filas cuyo valor final choca con el de otra, si alguna de ellas va
 *  a cambiar ese campo. Se marcan todas las del grupo. El vacío nunca choca. */
function marcarDuplicados(filas: FilaEvaluada[], campo: Campo): boolean {
  const grupos = new Map<string, FilaEvaluada[]>();
  for (const fila of filas) {
    const valor = valorFinal(fila, campo);
    if (valor === "") continue;
    const clave = claveDeUnicidad(valor);
    grupos.set(clave, [...(grupos.get(clave) ?? []), fila]);
  }

  let huboCambios = false;
  for (const grupo of grupos.values()) {
    if (grupo.length < 2 || !grupo.some((fila) => esEjecutable(fila) && fila.cambiaCampo[campo])) continue;
    for (const fila of grupo) {
      // Una fila ya duplicada por el otro campo conserva esa explicación.
      if (fila.estado === "duplicado" && fila.campoEnConflicto !== campo) continue;
      fila.campoEnConflicto = campo;
      fila.conflictoCon = grupo.filter((otra) => otra !== fila).map((otra) => otra.curso.id);
      if (fila.estado === "duplicado") continue;
      fila.estado = "duplicado";
      huboCambios = true;
    }
  }
  return huboCambios;
}

/** Enlaza cada fila a escribir con las filas a escribir que hoy tienen alguno de
 *  sus valores nuevos. */
function enlazarDependencias(filas: FilaEvaluada[]): FilaEvaluada[] {
  const ejecutables = filas.filter(esEjecutable);
  filas.forEach((fila) => (fila.dependeDe = []));

  for (const campo of CAMPOS) {
    const porValorActual = new Map<string, FilaEvaluada[]>();
    for (const fila of ejecutables) {
      if (fila.curso[campo] === "") continue;
      const clave = claveDeUnicidad(fila.curso[campo]);
      porValorActual.set(clave, [...(porValorActual.get(clave) ?? []), fila]);
    }

    for (const fila of ejecutables) {
      if (!fila.cambiaCampo[campo] || fila.propuesto[campo] === "") continue;
      const duenos = (porValorActual.get(claveDeUnicidad(fila.propuesto[campo])) ?? [])
        .filter((dueno) => dueno !== fila)
        .map((dueno) => dueno.curso.id);
      if (duenos.length === 0) continue;
      fila.campoEnConflicto = campo;
      fila.dependeDe = [...new Set([...fila.dependeDe, ...duenos])];
    }
  }
  return ejecutables;
}

/** Ordena por niveles de dependencia. Lo que no se puede ordenar forma un ciclo
 *  (o depende de uno): A quiere el valor de B y B el de A. */
function ordenarEnNiveles(ejecutables: FilaEvaluada[]) {
  const restantes = new Set(ejecutables);
  const niveles: FilaEvaluada[][] = [];

  while (restantes.size > 0) {
    const idsRestantes = new Set([...restantes].map((fila) => fila.curso.id));
    const nivel = [...restantes].filter((fila) => fila.dependeDe.every((id) => !idsRestantes.has(id)));
    if (nivel.length === 0) break;
    nivel.forEach((fila) => restantes.delete(fila));
    niveles.push(nivel);
  }

  return { niveles, sinOrden: [...restantes] };
}

function marcarCirculares(filas: FilaEvaluada[]): boolean {
  const { sinOrden } = ordenarEnNiveles(enlazarDependencias(filas));

  for (const fila of sinOrden) {
    fila.estado = "circular";
    fila.conflictoCon = fila.dependeDe;
  }
  return sinOrden.length > 0;
}

/** Excluir una fila hace que conserve su valor actual, y eso puede crear un
 *  choque nuevo: se repite hasta que el lote queda estable. Cada vuelta excluye
 *  al menos una fila, así que termina. */
function resolverColisiones(filas: FilaEvaluada[]): void {
  while (CAMPOS.some((campo) => marcarDuplicados(filas, campo)) || marcarCirculares(filas)) {
    // sin cuerpo: cada llamada ya aplica sus marcas
  }
}

function contarPorEstado(filas: FilaEvaluada[]): Record<EstadoFila, number> {
  const conteo: Record<EstadoFila, number> = {
    "sin-cambios": 0,
    vacio: 0,
    listo: 0,
    duplicado: 0,
    circular: 0,
    ocupado: 0,
    "sin-comprobar": 0,
    "demasiado-largo": 0,
    "sin-nombre-corto": 0,
  };
  for (const fila of filas) conteo[fila.estado] += 1;
  return conteo;
}

/** Valores nuevos y no vacíos de las filas, sin repetir. */
export function valoresDe(filas: FilaEvaluada[]): ValorPorComprobar[] {
  const valores = filas.flatMap((fila) =>
    CAMPOS.filter((campo) => fila.cambiaCampo[campo] && fila.propuesto[campo] !== "").map((campo) => ({
      campo,
      valor: fila.propuesto[campo],
    })),
  );
  return [...new Map(valores.map((valor) => [claveDeComprobacion(valor), valor])).values()];
}

export function evaluarLote(entrada: EntradaLote): Lote {
  const idsEnTabla = new Set(entrada.cursos.map((curso) => curso.id));
  const filas = entrada.cursos.map((curso) => evaluarFila(curso, entrada, idsEnTabla));
  resolverColisiones(filas);

  const ejecutables = enlazarDependencias(filas);
  const seleccionadas = filas.filter((fila) => fila.seleccionada);

  return {
    filas,
    porId: new Map(filas.map((fila) => [fila.curso.id, fila])),
    niveles: ordenarEnNiveles(ejecutables).niveles,
    cambios: ejecutables.length,
    sinCambios: seleccionadas.filter((fila) => !fila.cambia).length,
    bloqueados: seleccionadas.filter((fila) => fila.cambia && !esEjecutable(fila)).length,
    vaciados: ejecutables.filter((fila) => fila.accion === "vaciar").length,
    cambiosPorCampo: {
      idnumber: ejecutables.filter((fila) => fila.cambiaCampo.idnumber).length,
      shortname: ejecutables.filter((fila) => fila.cambiaCampo.shortname).length,
    },
    hayBloqueoDuro: seleccionadas.some((fila) => fila.cambia && ESTADOS_BLOQUEANTES.has(fila.estado)),
    valoresPorComprobar: valoresDe(ejecutables).filter(
      (valor) => !entrada.comprobaciones.has(claveDeComprobacion(valor)),
    ),
    conteoPorEstado: contarPorEstado(filas),
  };
}

// ── Copia asistida del nombre corto ──────────────────────────────────────────

export type ModoCopia = "vacios" | "seleccionadas" | "todas";

/** Filas a las que alcanza cada modo. «Vacíos» exige que tampoco haya una
 *  propuesta escrita: si alguien vació el campo a propósito, no se rellena. */
export function filasAlcanzadas(
  cursos: CursoDeCategoria[],
  propuestas: Propuestas,
  seleccion: ReadonlySet<number>,
  modo: ModoCopia,
): CursoDeCategoria[] {
  if (modo === "seleccionadas") return cursos.filter((curso) => seleccion.has(curso.id));
  if (modo === "todas") return cursos;
  return cursos.filter((curso) => curso.idnumber === "" && propuestaDe(curso, propuestas, "idnumber") === "");
}

/** Rellena la propuesta con el nombre corto. No ejecuta nada: devuelve las
 *  propuestas nuevas y los cursos cuyo valor cambiaría, para seleccionarlos. */
export function copiarNombreCorto(
  alcanzadas: CursoDeCategoria[],
  propuestas: Propuestas,
): { propuestas: Map<number, string>; cambiadas: number[] } {
  const siguientes = new Map(propuestas.idnumber);
  const cambiadas: number[] = [];

  for (const curso of alcanzadas) {
    const valor = normalizarValor(curso.shortname);
    siguientes.set(curso.id, valor);
    if (valor !== curso.idnumber) cambiadas.push(curso.id);
  }

  return { propuestas: siguientes, cambiadas };
}
