import type { CursoDeCategoria } from "@/lib/moodle/types";

import type { Campo } from "./types";
import { propuestaDe, type Propuestas } from "./plan";
import { excedeLongitud, normalizarValor } from "./valor";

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
  /** Valor con el que queda cada curso admitido, cambie o no. */
  finales: ReadonlyMap<number, string>;
  /** Ya tienen el texto en esa posición: no se duplica. */
  yaLoTienen: number;
  /** No tienen el texto que se quiere quitar: se dejan como están. */
  sinTextoAQuitar: number;
  /** Quitar el texto los dejaría sin nada propio. */
  quedarianVacios: number;
  /** Sin valor: el texto solo no identificaría al curso. */
  sinValor: number;
  demasiadoLargos: number;
}

/** Quita y añade texto en un extremo del valor propuesto de cada curso, sin
 *  ejecutar nada. Sin textos no hay cambios y cada curso conserva su valor.
 *
 *  Primero se mira si ya tiene el texto añadido: «X-2026-01» también termina en
 *  «-01», y repetir la operación lo convertiría en «X-2026-2026-01».
 *
 *  Parte de la propuesta y no del valor actual, para respetar lo editado. Los
 *  espacios del extremo exterior se quitan antes de comparar, porque el valor
 *  final se recorta: con ellos no se reconocería un texto ya añadido. */
export function planificarTexto(
  cursos: readonly CursoDeCategoria[],
  propuestas: Propuestas,
  campo: Campo,
  { quitar, texto, posicion }: CambioDeTexto,
): PlanTexto {
  const cambios: CambioTexto[] = [];
  const finales = new Map<number, string>();
  const conteo = { yaLoTienen: 0, sinTextoAQuitar: 0, quedarianVacios: 0, sinValor: 0, demasiadoLargos: 0 };

  const alInicio = posicion === "inicio";
  const sinEspacioExterior = (valor: string) => (alInicio ? valor.trimStart() : valor.trimEnd());
  const anadido = sinEspacioExterior(texto);
  const quitado = sinEspacioExterior(quitar);
  const tiene = (valor: string, parte: string) => (alInicio ? valor.startsWith(parte) : valor.endsWith(parte));

  for (const curso of cursos) {
    const antes = normalizarValor(propuestaDe(curso, propuestas, campo));
    if (!antes) {
      conteo.sinValor += 1;
      continue;
    }
    if (!anadido && !quitado) {
      finales.set(curso.id, antes);
      continue;
    }
    if (anadido && tiene(antes, anadido)) {
      conteo.yaLoTienen += 1;
      finales.set(curso.id, antes);
      continue;
    }
    if (!tiene(antes, quitado)) {
      conteo.sinTextoAQuitar += 1;
      continue;
    }

    const resto = alInicio ? antes.slice(quitado.length) : antes.slice(0, antes.length - quitado.length);
    if (!resto.trim()) {
      conteo.quedarianVacios += 1;
      continue;
    }

    const despues = normalizarValor(alInicio ? anadido + resto : resto + anadido);
    if (excedeLongitud(despues, campo)) conteo.demasiadoLargos += 1;
    cambios.push({ curso, antes, despues });
    finales.set(curso.id, despues);
  }

  return { cambios, finales, ...conteo };
}

/** Pone como nombre corto el Número ID con el que queda cada curso. Los cursos
 *  que la operación del Número ID descarta tampoco cambian de nombre corto. */
export function igualarNombreCorto(
  cursos: readonly CursoDeCategoria[],
  propuestas: Propuestas,
  finales: ReadonlyMap<number, string>,
): CambioTexto[] {
  return cursos.flatMap((curso) => {
    const antes = propuestaDe(curso, propuestas, "shortname");
    const despues = finales.get(curso.id);
    return despues === undefined || despues === antes ? [] : [{ curso, antes, despues }];
  });
}
