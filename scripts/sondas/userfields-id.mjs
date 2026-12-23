// Sonda: ¿Moodle respeta userfields=id en core_enrol_get_enrolled_users?
//
// El conteo de matriculados de /reportes/cursos-categoria pide solo el id para
// que los datos personales no pasen por la aplicación. Moodle ignora en silencio
// las opciones que no reconoce (ya pasó con roleid), así que esto se comprueba
// contra la instancia real antes de confiar en ello.
//
// Hace UNA llamada de solo lectura e imprime únicamente el número de elementos
// y las claves presentes. Nunca imprime valores.
//
// Uso:  node scripts/sondas/userfields-id.mjs <courseid>
// Variables de entorno: MOODLE_URL y MOODLE_TOKEN (el token nunca va en la línea
// de comandos, para que no quede en el historial).
//
// Salida: 0 si solo aparece `id`; 2 si aparecen más claves; 1 si falla.

import https from "node:https";

const moodleUrl = process.env.MOODLE_URL?.trim().replace(/\/+$/, "");
const token = process.env.MOODLE_TOKEN?.trim();
const courseId = Number(process.argv[2]);

if (!moodleUrl || !token || !Number.isInteger(courseId) || courseId <= 0) {
  console.error("Uso: node scripts/sondas/userfields-id.mjs <courseid>  (con MOODLE_URL y MOODLE_TOKEN definidos)");
  process.exit(1);
}

const ocultarToken = (texto) => String(texto).split(token).join("[token oculto]");

// Mismo criterio que lib/moodle/moodle.service.ts: los certificados de la
// instancia pueden venir con la cadena incompleta.
function post(url, cuerpo) {
  return new Promise((resolve, reject) => {
    const peticion = https.request(
      url,
      {
        method: "POST",
        rejectUnauthorized: false,
        headers: { "Content-Type": "application/x-www-form-urlencoded", "Content-Length": Buffer.byteLength(cuerpo) },
      },
      (respuesta) => {
        let datos = "";
        respuesta.setEncoding("utf8");
        respuesta.on("data", (trozo) => (datos += trozo));
        respuesta.on("end", () => resolve({ status: respuesta.statusCode, datos }));
      },
    );
    peticion.on("error", reject);
    peticion.end(cuerpo);
  });
}

const cuerpo = new URLSearchParams({
  wstoken: token,
  moodlewsrestformat: "json",
  wsfunction: "core_enrol_get_enrolled_users",
  courseid: String(courseId),
  "options[0][name]": "userfields",
  "options[0][value]": "id",
}).toString();

try {
  const { status, datos } = await post(`${moodleUrl}/webservice/rest/server.php`, cuerpo);
  const json = JSON.parse(datos);

  if (!Array.isArray(json)) {
    const codigo = json && typeof json === "object" ? json.errorcode ?? "(sin errorcode)" : "(respuesta no reconocida)";
    console.error(`Moodle no devolvió una lista (HTTP ${status}). errorcode: ${ocultarToken(codigo)}`);
    process.exit(1);
  }

  const claves = [...new Set(json.flatMap((usuario) => Object.keys(usuario ?? {})))].sort();
  const extra = claves.filter((clave) => clave !== "id");

  console.log(`Curso ${courseId}: ${json.length} matrículas`);
  console.log(`Claves del primer elemento: ${json.length > 0 ? Object.keys(json[0]).sort().join(", ") : "(curso sin matrículas)"}`);
  console.log(`Claves en todos los elementos: ${claves.join(", ") || "(ninguna)"}`);

  if (json.length === 0) {
    console.log("NO CONCLUYENTE: el curso no tiene matrículas. Repite con un curso que tenga participantes.");
    process.exit(1);
  }
  if (extra.length > 0) {
    console.log(`FALLA: Moodle ignora userfields=id y devuelve además: ${extra.join(", ")}. Hay que replantear el conteo.`);
    process.exit(2);
  }
  console.log("OK: Moodle respeta userfields=id. Solo llega el id de cada matrícula.");
} catch (err) {
  console.error(`La sonda falló: ${ocultarToken(err instanceof Error ? err.message : err)}`);
  process.exit(1);
}
