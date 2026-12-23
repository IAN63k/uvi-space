import { downloadCsv } from "@/lib/matriculas/helpers";

import type { Campo, ResultadoCurso } from "./types";

const ENCABEZADO = [
  "ID curso",
  "Nombre completo",
  "Número ID anterior",
  "Número ID propuesto",
  "Número ID en Moodle (verificado)",
  "Nombre corto anterior",
  "Nombre corto propuesto",
  "Nombre corto en Moodle (verificado)",
  "Estado",
  "Detalle",
];

const ETIQUETA_ESTADO: Record<ResultadoCurso["estado"], string> = {
  aplicado: "Aplicado",
  omitido: "Omitido",
  error: "Error",
};

const verificadoDe = (r: ResultadoCurso, campo: Campo) =>
  r.verificado?.[campo] ?? (r.estado === "omitido" ? "(no se escribió)" : "(no se pudo releer)");

/** Los Números ID van como texto exacto. Excel puede mostrar «00123» como 123
 *  al abrir el archivo, pero el CSV contiene la cadena original. El detalle es
 *  el mensaje crudo de Moodle, sin reescribir: el token ya se filtró en el
 *  servidor. */
export function descargarResultado(resultados: ResultadoCurso[]): void {
  const filas = resultados.map((r) => [
    r.courseId,
    r.fullname,
    r.anterior.idnumber,
    r.esperado.idnumber,
    verificadoDe(r, "idnumber"),
    r.anterior.shortname,
    r.esperado.shortname,
    verificadoDe(r, "shortname"),
    ETIQUETA_ESTADO[r.estado],
    r.detalle ?? "",
  ]);

  const fecha = new Date().toISOString().slice(0, 10);
  downloadCsv(`numero-id-cursos-${fecha}.csv`, [ENCABEZADO, ...filas]);
}
