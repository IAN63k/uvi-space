import type { MoodleConfig } from "@/lib/encrypted-local-storage";
import { postMoodleJson } from "@/lib/moodle/api-client";

export async function contarMatriculas(config: MoodleConfig, courseId: number): Promise<number> {
  const { total } = await postMoodleJson<{ courseId: number; total: number }>(
    "/api/moodle/cursos-categoria/matriculados",
    config,
    { courseId },
  );
  return total;
}
