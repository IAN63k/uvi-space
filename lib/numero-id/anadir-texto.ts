import type { CursoDeCategoria } from "@/lib/moodle/types";

import { propuestaDe } from "./plan";
import { excedeLongitud, normalizarIdnumber } from "./valor";

export type PosicionTexto = "inicio" | "final";

export interface TextoAnadido {
  texto: string;
  posicion: PosicionTexto;
}

export interface CambioTexto {
  curso: CursoDeCategoria;
  antes: string;
  despues: string;
}

export interface PlanTexto {
  cambios: CambioTexto[];
  /** Ya tienen el texto en esa posición: no se duplica. */
  yaLoTienen: number;
  /** Sin Número ID: el texto solo no identificaría al curso. */
  sinNumeroId: number;
  demasiadoLargos: number;
}

/** Añade un texto al Número ID propuesto de cada curso, sin ejecutar nada.
 *
 *  Parte de la propuesta y no del valor actual, para respetar lo editado. Los
 *  espacios del extremo exterior se quitan antes de comparar, porque el valor
 *  final se recorta: con ellos no se reconocería un texto ya añadido. */
export function planificarTexto(
  cursos: readonly CursoDeCategoria[],
  propuestas: ReadonlyMap<number, string>,
  { texto, posicion }: TextoAnadido,
): PlanTexto {
  const plan: PlanTexto = { cambios: [], yaLoTienen: 0, sinNumeroId: 0, demasiadoLargos: 0 };
  if (!texto.trim()) return plan;

  const alInicio = posicion === "inicio";
  const anadido = alInicio ? texto.trimStart() : texto.trimEnd();

  for (const curso of cursos) {
    const antes = normalizarIdnumber(propuestaDe(curso, propuestas));
    if (!antes) {
      plan.sinNumeroId += 1;
    } else if (alInicio ? antes.startsWith(anadido) : antes.endsWith(anadido)) {
      plan.yaLoTienen += 1;
    } else {
      const despues = alInicio ? anadido + antes : antes + anadido;
      if (excedeLongitud(despues)) plan.demasiadoLargos += 1;
      plan.cambios.push({ curso, antes, despues });
    }
  }
  return plan;
}
