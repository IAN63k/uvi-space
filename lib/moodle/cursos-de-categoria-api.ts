import type { MoodleConfig } from "@/lib/encrypted-local-storage";
import { postMoodleJson } from "@/lib/moodle/api-client";
import type { CursosDeCategoriaResponse } from "@/lib/moodle/types";

/** Cursos de una categoría, con o sin su árbol de subcategorías. */
export function consultarCursosDeCategoria(
  config: MoodleConfig,
  categoryId: number,
  incluirSubcategorias: boolean,
): Promise<CursosDeCategoriaResponse> {
  return postMoodleJson<CursosDeCategoriaResponse>("/api/moodle/categorias/cursos", config, {
    categoryId,
    incluirSubcategorias,
  });
}
