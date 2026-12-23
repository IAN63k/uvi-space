import type { CursoDeCategoria } from "@/lib/moodle/types";

import { propuestaDe } from "./plan";
import { excedeLongitud, normalizarIdnumber } from "./valor";

export type PosicionTexto = "inicio" | "final";

export interface CambioDeTexto {
  /** Texto que se quita antes de añadir, en la misma posición. Vacío: nada. */
  quitar: string;
  /** Texto que se añade. Vacío: solo se quita. */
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
  /** No tienen el texto que se quiere quitar: se dejan como están. */
  sinTextoAQuitar: number;
  /** Quitar el texto los dejaría sin nada propio. */
  quedarianVacios: number;
  /** Sin Número ID: el texto solo no identificaría al curso. */
  sinNumeroId: number;
  demasiadoLargos: number;
}

/** Quita y añade texto en un extremo del Número ID propuesto de cada curso, sin
 *  ejecutar nada.
 *
 *  Primero se mira si ya tiene el texto añadido: «X-2026-01» también termina en
 *  «-01», y repetir la operación lo convertiría en «X-2026-2026-01».
 *
 *  Parte de la propuesta y no del valor actual, para respetar lo editado. Los
 *  espacios del extremo exterior se quitan antes de comparar, porque el valor
 *  final se recorta: con ellos no se reconocería un texto ya añadido. */
export function planificarTexto(
  cursos: readonly CursoDeCategoria[],
  propuestas: ReadonlyMap<number, string>,
  { quitar, texto, posicion }: CambioDeTexto,
): PlanTexto {
  const plan: PlanTexto = {
    cambios: [],
    yaLoTienen: 0,
    sinTextoAQuitar: 0,
    quedarianVacios: 0,
    sinNumeroId: 0,
    demasiadoLargos: 0,
  };

  const alInicio = posicion === "inicio";
  const sinEspacioExterior = (valor: string) => (alInicio ? valor.trimStart() : valor.trimEnd());
  const anadido = sinEspacioExterior(texto);
  const quitado = sinEspacioExterior(quitar);
  if (!anadido && !quitado) return plan;

  const tiene = (valor: string, parte: string) => (alInicio ? valor.startsWith(parte) : valor.endsWith(parte));

  for (const curso of cursos) {
    const antes = normalizarIdnumber(propuestaDe(curso, propuestas));
    if (!antes) {
      plan.sinNumeroId += 1;
    } else if (anadido && tiene(antes, anadido)) {
      plan.yaLoTienen += 1;
    } else if (!tiene(antes, quitado)) {
      plan.sinTextoAQuitar += 1;
    } else {
      const resto = alInicio ? antes.slice(quitado.length) : antes.slice(0, antes.length - quitado.length);
      if (!resto.trim()) {
        plan.quedarianVacios += 1;
        continue;
      }
      const despues = normalizarIdnumber(alInicio ? anadido + resto : resto + anadido);
      if (excedeLongitud(despues)) plan.demasiadoLargos += 1;
      plan.cambios.push({ curso, antes, despues });
    }
  }
  return plan;
}
