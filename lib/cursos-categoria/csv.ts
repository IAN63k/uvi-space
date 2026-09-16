import { downloadCsv } from "@/lib/matriculas/helpers";
import { fechaIso } from "@/lib/moodle/fechas";
import type { CursoDeCategoria } from "@/lib/moodle/types";

import { SIN_CONTAR, type EstadoConteo } from "./types";

interface ExportacionCursos {
  cursos: readonly CursoDeCategoria[];
  conteos: ReadonlyMap<number, EstadoConteo>;
  moodleUrl: string;
  nombreCategoria: string;
  incluirCategoria: boolean;
}

export const urlDelCurso = (moodleUrl: string, courseId: number) =>
  `${moodleUrl.replace(/\/+$/, "")}/course/view.php?id=${courseId}`;

const slug = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();

/** Fechas en AAAA-MM-DD para que Excel las reconozca. Un conteo pendiente o
 *  fallido sale vacío, no como texto, para que la columna siga siendo numérica. */
export function descargarCursos({ cursos, conteos, moodleUrl, nombreCategoria, incluirCategoria }: ExportacionCursos): void {
  const encabezado = [
    "Nombre completo",
    "Número ID",
    "Nombre corto",
    "URL del curso",
    "Fecha de inicio",
    "Fecha de finalización",
    "Matriculados (incluye suspendidos)",
    ...(incluirCategoria ? ["Categoría"] : []),
  ];

  const filas = cursos.map((curso) => {
    const conteo = conteos.get(curso.id) ?? SIN_CONTAR;
    return [
      curso.fullname,
      curso.idnumber,
      curso.shortname,
      urlDelCurso(moodleUrl, curso.id),
      fechaIso(curso.startdate),
      fechaIso(curso.enddate),
      conteo.estado === "ok" ? conteo.total : "",
      ...(incluirCategoria ? [curso.categoryName] : []),
    ];
  });

  const hoy = fechaIso(Math.floor(Date.now() / 1000));
  downloadCsv(`cursos-${slug(nombreCategoria) || "categoria"}-${hoy}.csv`, [encabezado, ...filas]);
}
