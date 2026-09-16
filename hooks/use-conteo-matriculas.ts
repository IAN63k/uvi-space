"use client";

import { useCallback, useRef, useState } from "react";

import { contarMatriculas } from "@/lib/cursos-categoria/api";
import type { EstadoConteo } from "@/lib/cursos-categoria/types";
import type { MoodleConfig } from "@/lib/encrypted-local-storage";
import { mapConConcurrencia } from "@/lib/moodle/concurrency";

/** Moodle es un servidor compartido: nunca más de 3 llamadas en vuelo. */
const CONCURRENCIA = 3;

/** Conteo de matrículas curso por curso. Solo cuenta cuando se llama a
 *  `contar`: buscar u ordenar la tabla no relanza nada.
 *
 *  `reiniciar` invalida la ronda en curso: sus tareas en vuelo terminan sin
 *  escribir y las que quedaban en cola no llegan a llamar a Moodle. Cada ronda
 *  espera a que la anterior se vacíe, para no superar la concurrencia. */
export function useConteoMatriculas(config: MoodleConfig | null) {
  const [conteos, setConteos] = useState<ReadonlyMap<number, EstadoConteo>>(new Map());
  const generacion = useRef(0);
  const rondaAnterior = useRef<Promise<unknown>>(Promise.resolve());

  const fijar = useCallback((courseIds: readonly number[], estado: EstadoConteo) => {
    setConteos((previos) => {
      const siguientes = new Map(previos);
      courseIds.forEach((id) => siguientes.set(id, estado));
      return siguientes;
    });
  }, []);

  const reiniciar = useCallback(() => {
    generacion.current += 1;
    setConteos(new Map());
  }, []);

  const contar = useCallback(
    async (courseIds: readonly number[]) => {
      if (!config || courseIds.length === 0) return;

      const propia = generacion.current;
      const vigente = () => generacion.current === propia;
      fijar(courseIds, { estado: "pendiente" });

      const contarUno = async (courseId: number) => {
        if (!vigente()) return;
        let resultado: EstadoConteo;
        try {
          resultado = { estado: "ok", total: await contarMatriculas(config, courseId) };
        } catch (err) {
          resultado = { estado: "error", mensaje: err instanceof Error ? err.message : "Error inesperado al contar" };
        }
        if (vigente()) fijar([courseId], resultado);
      };

      const ronda = rondaAnterior.current.then(() => mapConConcurrencia(courseIds, CONCURRENCIA, contarUno));
      rondaAnterior.current = ronda.catch(() => undefined);
      await ronda;
    },
    [config, fijar],
  );

  return { conteos, contar, reiniciar };
}
