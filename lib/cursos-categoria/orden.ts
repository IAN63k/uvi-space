import { tieneFecha } from "@/lib/moodle/fechas";
import type { CursoDeCategoria } from "@/lib/moodle/types";

import { SIN_CONTAR, type EstadoConteo } from "./types";

export type ColumnaOrdenable =
  | "fullname"
  | "idnumber"
  | "shortname"
  | "startdate"
  | "enddate"
  | "matriculas"
  | "categoria";

export interface Orden {
  columna: ColumnaOrdenable;
  direccion: "asc" | "desc";
}

type Clave = string | number | null;

/** Valor por el que se ordena. null = sin dato (sin fecha, conteo no
 *  disponible): esas filas van siempre al final, en cualquier dirección. */
function claveDe(curso: CursoDeCategoria, columna: ColumnaOrdenable, conteo: EstadoConteo): Clave {
  switch (columna) {
    case "fullname":
    case "idnumber":
    case "shortname":
      return curso[columna];
    case "categoria":
      return curso.categoryName;
    case "startdate":
    case "enddate":
      return tieneFecha(curso[columna]) ? curso[columna] : null;
    case "matriculas":
      return conteo.estado === "ok" ? conteo.total : null;
  }
}

function comparar(a: string | number, b: string | number): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "es", { numeric: true, sensitivity: "base" });
}

export function ordenarCursos(
  cursos: readonly CursoDeCategoria[],
  orden: Orden,
  conteos: ReadonlyMap<number, EstadoConteo>,
): CursoDeCategoria[] {
  const signo = orden.direccion === "asc" ? 1 : -1;
  const conClave = cursos.map((curso) => ({
    curso,
    clave: claveDe(curso, orden.columna, conteos.get(curso.id) ?? SIN_CONTAR),
  }));

  const porNombre = (a: CursoDeCategoria, b: CursoDeCategoria) => a.fullname.localeCompare(b.fullname, "es");

  conClave.sort((a, b) => {
    if (a.clave === null || b.clave === null) {
      return Number(a.clave === null) - Number(b.clave === null) || porNombre(a.curso, b.curso);
    }
    return signo * comparar(a.clave, b.clave) || porNombre(a.curso, b.curso);
  });

  return conClave.map(({ curso }) => curso);
}

/** Busca en nombre completo, nombre corto y Número ID. */
export function filtrarCursos(cursos: readonly CursoDeCategoria[], busqueda: string): readonly CursoDeCategoria[] {
  const texto = busqueda.trim().toLocaleLowerCase("es");
  if (!texto) return cursos;

  return cursos.filter((curso) =>
    [curso.fullname, curso.shortname, curso.idnumber].some((campo) =>
      campo.toLocaleLowerCase("es").includes(texto),
    ),
  );
}
