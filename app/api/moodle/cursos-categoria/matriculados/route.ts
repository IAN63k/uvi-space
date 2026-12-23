import { NextResponse } from "next/server";

import { MoodleApiError, countCourseEnrolments } from "@/lib/moodle/moodle.service";
import { sinToken } from "@/lib/moodle/sanitize";

type RequestBody = {
  moodleUrl: string;
  token: string;
  courseId: number;
};

/** errorcode de Moodle que significan «el token no puede ver los participantes».
 *  Se clasifica por código y no por mensaje, que llega traducido. */
const CODIGOS_DE_PERMISO = new Set(["nopermissions", "accessexception", "requireloginerror"]);

const MENSAJE_SIN_PERMISO =
  "El token no puede ver los participantes de este curso. Falta la capacidad moodle/course:viewparticipants.";

/** Cuenta las matrículas de un curso. Un curso por petición: el cliente controla
 *  la concurrencia y va pintando cada celda. Solo devuelve el número; la lista
 *  de ids se descarta aquí y nunca llega al navegador. */
export async function POST(request: Request) {
  let body: Partial<RequestBody>;

  try {
    body = (await request.json()) as Partial<RequestBody>;
  } catch {
    return NextResponse.json({ message: "Cuerpo de solicitud inválido" }, { status: 400 });
  }

  const { moodleUrl, token, courseId } = body;

  if (!moodleUrl || typeof moodleUrl !== "string" || !moodleUrl.trim()) {
    return NextResponse.json({ message: "Falta la URL de Moodle" }, { status: 400 });
  }

  if (!token || typeof token !== "string" || !token.trim()) {
    return NextResponse.json({ message: "Falta el token de la API de Moodle" }, { status: 400 });
  }

  if (!Number.isInteger(courseId) || (courseId as number) <= 0) {
    return NextResponse.json({ message: "Falta el ID del curso o no es válido" }, { status: 400 });
  }

  const tkn = token.trim();

  try {
    const total = await countCourseEnrolments(moodleUrl.trim(), tkn, courseId as number);
    return NextResponse.json({ courseId, total });
  } catch (err) {
    if (err instanceof MoodleApiError && err.errorcode && CODIGOS_DE_PERMISO.has(err.errorcode)) {
      return NextResponse.json({ message: MENSAJE_SIN_PERMISO }, { status: 403 });
    }
    const detalle = err instanceof Error ? err.message : "Error inesperado al contar los matriculados";
    return NextResponse.json({ message: sinToken(detalle, tkn) }, { status: 502 });
  }
}
