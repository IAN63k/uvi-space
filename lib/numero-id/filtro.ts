import { ESTADOS_EN_CONFLICTO, type EstadoFila, type FilaEvaluada } from "./plan";
import { claveDeUnicidad } from "./valor";

export type CampoBusqueda = "todo" | "nombre" | "nombre-corto" | "numero-id";

export interface FiltroCursos {
  texto: string;
  campo: CampoBusqueda;
  estado: "todos" | "conflictos" | EstadoFila;
}

export const SIN_FILTRO: FiltroCursos = { texto: "", campo: "todo", estado: "todos" };

export const hayFiltro = ({ texto, estado }: FiltroCursos) => texto.trim() !== "" || estado !== "todos";

/** El Número ID y el nombre corto se buscan en el valor actual y en el propuesto. */
function textosDe({ curso, propuesto }: FilaEvaluada, campo: CampoBusqueda): string[] {
  switch (campo) {
    case "nombre":
      return [curso.fullname];
    case "nombre-corto":
      return [curso.shortname, propuesto.shortname];
    case "numero-id":
      return [curso.idnumber, propuesto.idnumber];
    case "todo":
      return [curso.fullname, curso.shortname, curso.idnumber, propuesto.shortname, propuesto.idnumber];
  }
}

/** Coincidencia parcial, sin distinguir mayúsculas ni tildes. El ID de curso
 *  solo se busca en «todo» y debe ser exacto. */
export function filtrarFilas(filas: readonly FilaEvaluada[], { texto, campo, estado }: FiltroCursos): FilaEvaluada[] {
  const buscado = claveDeUnicidad(texto.trim());

  return filas.filter((fila) => {
    const coincideEstado =
      estado === "todos" || (estado === "conflictos" ? ESTADOS_EN_CONFLICTO.has(fila.estado) : fila.estado === estado);
    if (!coincideEstado) return false;
    if (!buscado) return true;
    return (
      textosDe(fila, campo).some((valor) => claveDeUnicidad(valor).includes(buscado)) ||
      (campo === "todo" && String(fila.curso.id) === buscado)
    );
  });
}
