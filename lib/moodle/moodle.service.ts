import https from "node:https";
import axios from "axios";
import type { MoodleCategory, MoodleCourse, MoodleEnrolledUser, MoodleForumDiscussion, ValidationRules, CourseError, CourseValidationResult, CategoryNode, CourseSummary, CourseSection, CourseModuleDetail, MoodlePage, MoodleForum, MoodleBlock, GradeTreeNode, GradeItem, MoodleAssignment, MoodleQuiz, MoodleUser, MoodleUserCourse, UserSearchField, BulkUserField, EnrolmentData, UnenrolmentData, RoleAssignmentData, MoodleWarning } from "./types";

/** Excepción devuelta por Moodle. Conserva `errorcode` porque, a diferencia del
 *  mensaje, no depende del idioma de la instancia: es lo que permite clasificar
 *  un fallo (por ejemplo `nopermissions`) sin leer texto traducido. */
export class MoodleApiError extends Error {
  readonly errorcode: string | undefined;

  constructor(message: string, errorcode: string | undefined) {
    super(message);
    this.name = "MoodleApiError";
    this.errorcode = errorcode;
  }
}

// Axios instance with a custom HTTPS agent that:
// - Disables strict SSL verification (handles self-signed / intermediate certs common in .edu environments)
// - Sets a browser-like User-Agent to avoid WAF rejections
const moodleClient = axios.create({
  timeout: 30_000,
  httpsAgent: new https.Agent({ rejectUnauthorized: false }),
  headers: {
    "User-Agent": "Mozilla/5.0 (compatible; UVI-Space/1.0)",
    "Accept": "application/json, text/plain, */*",
  },
});

type ApiCallParams = {
  moodleUrl: string;
  token: string;
  wsfunction: string;
  extraParams?: Record<string, string | number>;
  /** Sobrescribe el timeout por defecto del cliente (ms) */
  timeoutMs?: number;
};

async function apiCall<T>({ moodleUrl, token, wsfunction, extraParams = {}, timeoutMs }: ApiCallParams): Promise<T> {
  const base = moodleUrl.replace(/\/$/, "");
  const url = `${base}/webservice/rest/server.php`;

  const { data } = await moodleClient.get<T>(url, {
    params: {
      wstoken: token,
      moodlewsrestformat: "json",
      wsfunction,
      ...extraParams,
    },
    ...(timeoutMs !== undefined && { timeout: timeoutMs }),
  });

  if (data && typeof data === "object" && "exception" in data) {
    const err = data as { message?: string; errorcode?: string; debuginfo?: string };
    const detail = err.debuginfo ? ` (${err.debuginfo})` : "";
    throw new MoodleApiError((err.message ?? err.errorcode ?? `Error en ${wsfunction}`) + detail, err.errorcode);
  }

  return data;
}

type ApiPostParams = {
  moodleUrl: string;
  token: string;
  wsfunction: string;
  params?: Record<string, string | number>;
};

/** Variante POST (form-urlencoded) de apiCall para operaciones de escritura
 *  como enrol_manual_enrol_users, que reciben arrays y no deben ir en la URL. */
async function apiCallPost<T>({ moodleUrl, token, wsfunction, params = {} }: ApiPostParams): Promise<T> {
  const base = moodleUrl.replace(/\/$/, "");
  const url = `${base}/webservice/rest/server.php`;

  const body = new URLSearchParams();
  body.append("wstoken", token);
  body.append("moodlewsrestformat", "json");
  body.append("wsfunction", wsfunction);
  for (const [key, value] of Object.entries(params)) {
    body.append(key, String(value));
  }

  const { data } = await moodleClient.post<T>(url, body.toString(), {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });

  if (data && typeof data === "object" && "exception" in data) {
    const err = data as { message?: string; errorcode?: string; debuginfo?: string };
    const detail = err.debuginfo ? ` (${err.debuginfo})` : "";
    throw new MoodleApiError((err.message ?? err.errorcode ?? `Error en ${wsfunction}`) + detail, err.errorcode);
  }

  return data;
}

async function getDirectSubcategories(moodleUrl: string, token: string, parentId: number): Promise<MoodleCategory[]> {
  const data = await apiCall<MoodleCategory[]>({
    moodleUrl,
    token,
    wsfunction: "core_course_get_categories",
    extraParams: {
      "criteria[0][key]": "parent",
      "criteria[0][value]": parentId,
    },
  });

  return Array.isArray(data) ? data : [];
}

export async function getCategoryInfo(moodleUrl: string, token: string, categoryId: number): Promise<MoodleCategory | null> {
  const data = await apiCall<MoodleCategory[]>({
    moodleUrl,
    token,
    wsfunction: "core_course_get_categories",
    extraParams: {
      "criteria[0][key]": "id",
      "criteria[0][value]": categoryId,
    },
  });

  return Array.isArray(data) && data.length > 0 ? (data[0] ?? null) : null;
}

export async function getAllSubcategoriesFlat(
  moodleUrl: string,
  token: string,
  rootId: number,
  visited = new Set<number>(),
): Promise<MoodleCategory[]> {
  // Guard against cycles or Moodle returning the same category in multiple levels
  if (visited.has(rootId)) return [];
  visited.add(rootId);

  const direct = await getDirectSubcategories(moodleUrl, token, rootId);
  const unique = direct.filter((cat) => !visited.has(cat.id));
  unique.forEach((cat) => visited.add(cat.id));

  const nested = await Promise.all(unique.map((cat) => getAllSubcategoriesFlat(moodleUrl, token, cat.id, visited)));
  return [...unique, ...nested.flat()];
}

export async function getCoursesByCategory(moodleUrl: string, token: string, categoryId: number): Promise<MoodleCourse[]> {
  const data = await apiCall<{ courses?: MoodleCourse[] }>({
    moodleUrl,
    token,
    wsfunction: "core_course_get_courses_by_field",
    extraParams: { field: "category", value: categoryId },
  });

  return data.courses ?? [];
}

export async function getAllCourses(moodleUrl: string, token: string): Promise<MoodleCourse[]> {
  const data = await apiCall<MoodleCourse[]>({
    moodleUrl,
    token,
    wsfunction: "core_course_get_courses",
  });

  return Array.isArray(data) ? data.filter((c) => c.id !== 1) : [];
}

/** Resolves the best available image URL from a Moodle course object.
 *  - Prefers `courseimage` (Moodle 3.6+, public URL, no token needed).
 *  - Falls back to `overviewfiles[0]` (older versions, requires token param).
 */
function resolveCourseImage(course: MoodleCourse, token: string): string | undefined {
  if (course.courseimage) return course.courseimage;

  const imageFile = course.overviewfiles?.find(
    (f) => !f.mimetype || f.mimetype.startsWith("image/"),
  );
  if (imageFile?.fileurl) {
    // Moodle webservice files require the token as a query param
    const sep = imageFile.fileurl.includes("?") ? "&" : "?";
    return `${imageFile.fileurl}${sep}token=${encodeURIComponent(token)}`;
  }

  return undefined;
}

/** Converts a date string "YYYY-MM-DD" to a Unix timestamp (seconds) */
function dateStringToTimestamp(value: string | number): number {
  if (typeof value === "number") return value;
  const ts = Math.floor(new Date(value).getTime() / 1000);
  return isNaN(ts) ? 0 : ts;
}

export function validateCourse(course: MoodleCourse, rules: ValidationRules): CourseError[] {
  const errors: CourseError[] = [];

  for (const [field, expected] of Object.entries(rules)) {
    // ── Validaciones sintéticas de contenido ────────────────────────────────
    if (field === "fullname_contains") {
      const text = String(expected).trim().toLowerCase();
      if (text && !course.fullname.toLowerCase().includes(text)) {
        errors.push({ field, expected, actual: course.fullname });
      }
      continue;
    }

    // ── Validaciones sintéticas de existencia ───────────────────────────────
    if (field === "shortname_exists") {
      if (!course.shortname?.trim()) {
        errors.push({ field, expected, actual: course.shortname ?? "" });
      }
      continue;
    }
    if (field === "idnumber_exists") {
      if (!course.idnumber?.trim()) {
        errors.push({ field, expected, actual: course.idnumber ?? "" });
      }
      continue;
    }
    if (field === "startdate_exists") {
      if (!course.startdate || course.startdate === 0) {
        errors.push({ field, expected, actual: course.startdate ?? 0 });
      }
      continue;
    }
    if (field === "enddate_exists") {
      if (!course.enddate || course.enddate === 0) {
        errors.push({ field, expected, actual: course.enddate ?? 0 });
      }
      continue;
    }

    // ── Validaciones sintéticas de rango de fechas ──────────────────────────
    if (field === "startdate_min") {
      const minTs = dateStringToTimestamp(expected as string | number);
      if (!course.startdate || course.startdate < minTs) {
        errors.push({ field, expected, actual: course.startdate ?? 0 });
      }
      continue;
    }
    if (field === "enddate_max") {
      const maxTs = dateStringToTimestamp(expected as string | number);
      if (!course.enddate || course.enddate > maxTs) {
        errors.push({ field, expected, actual: course.enddate ?? 0 });
      }
      continue;
    }

    // ── Validaciones de igualdad (campos estándar) ───────────────────────────
    // Moodle puede devolver campos como boolean (true/false) o como número (1/0) dependiendo
    // de la versión. Normalizamos ambos lados a número para hacer la comparación correcta.
    const toNum = (v: unknown): unknown => (v === true ? 1 : v === false ? 0 : v);

    const expectedNorm = typeof expected === "boolean" ? (expected ? 1 : 0) : expected;
    const actual       = course[field as keyof MoodleCourse];
    const actualNorm   = toNum(actual);

    if (actualNorm !== expectedNorm) {
      errors.push({ field, expected, actual: actual as string | number | null | undefined });
    }
  }

  return errors;
}

function buildCategoryTree(
  allCategories: MoodleCategory[],
  parentId: number,
  courseMap: Map<number, MoodleCourse[]>,
  resultMap: Map<number, CourseValidationResult>,
): CategoryNode[] {
  return allCategories
    .filter((c) => c.parent === parentId)
    .map((cat) => ({
      id: cat.id,
      name: cat.name,
      idnumber: cat.idnumber,
      parent: cat.parent,
      coursecount: cat.coursecount,
      children: buildCategoryTree(allCategories, cat.id, courseMap, resultMap),
      courses: (courseMap.get(cat.id) ?? []).map((course): CourseSummary => {
        const result = resultMap.get(course.id);
        return {
          id: course.id,
          shortname: course.shortname,
          fullname: course.fullname,
          idnumber: course.idnumber ?? "",
          status: result?.status ?? "OK",
          errorCount: result?.errors.length ?? 0,
        };
      }),
    }));
}

export async function runRevision(
  moodleUrl: string,
  token: string,
  rules: ValidationRules,
  categoryId?: number,
): Promise<{
  results: CourseValidationResult[];
  categoryTree: CategoryNode[];
  errorsByField: Record<string, number>;
}> {
  let courses: MoodleCourse[];
  let allCategories: MoodleCategory[] = [];
  let rootCategory: MoodleCategory | null = null;

  if (categoryId) {
    rootCategory = await getCategoryInfo(moodleUrl, token, categoryId);
    const subcategories = await getAllSubcategoriesFlat(moodleUrl, token, categoryId);
    allCategories = rootCategory ? [rootCategory, ...subcategories] : subcategories;

    const allCategoryIds = allCategories.map((c) => c.id);
    const courseArrays = await Promise.all(allCategoryIds.map((id) => getCoursesByCategory(moodleUrl, token, id)));
    const seenIds = new Set<number>();
    courses = [];
    for (const arr of courseArrays) {
      for (const course of arr) {
        if (!seenIds.has(course.id)) {
          seenIds.add(course.id);
          courses.push(course);
        }
      }
    }
  } else {
    courses = await getAllCourses(moodleUrl, token);
  }

  const categoryNameMap = new Map(allCategories.map((c) => [c.id, c.name]));
  const courseMap = new Map<number, MoodleCourse[]>();
  const resultMap = new Map<number, CourseValidationResult>();
  const errorsByField: Record<string, number> = {};

  const results: CourseValidationResult[] = courses.map((course) => {
    const errors = validateCourse(course, rules);

    for (const err of errors) {
      errorsByField[err.field] = (errorsByField[err.field] ?? 0) + 1;
    }

    const result: CourseValidationResult = {
      id: course.id,
      shortname: course.shortname,
      fullname: course.fullname,
      idnumber: course.idnumber ?? "",
      categoryId: course.categoryid,
      categoryName: categoryNameMap.get(course.categoryid) ?? `Categoría ${course.categoryid}`,
      // Configuración general
      visible: course.visible ?? 0,
      format: course.format,
      maxbytes: course.maxbytes ?? 0,
      enablecompletion: course.enablecompletion ?? 0,
      lang: course.lang ?? "",
      startdate: course.startdate,
      enddate: course.enddate,
      forcetheme: course.forcetheme ?? "",
      summaryformat: course.summaryformat ?? 0,
      // Apariencia
      newsitems: course.newsitems ?? 0,
      showgrades: course.showgrades ?? 1,
      showreports: course.showreports ?? 0,
      showactivitydates: course.showactivitydates ?? 0,
      showcompletionconditions: course.showcompletionconditions ?? 0,
      // Grupos
      groupmode: course.groupmode ?? 0,
      groupmodeforce: course.groupmodeforce ?? 0,
      defaultgroupingid: course.defaultgroupingid ?? 0,
      // Finalización
      completionnotify: course.completionnotify ?? 0,
      // Estado
      status: errors.length === 0 ? "OK" : "FAIL",
      errors,
      courseUrl: `${moodleUrl.replace(/\/$/, "")}/course/view.php?id=${course.id}`,
      overviewImageUrl: resolveCourseImage(course, token),
    };

    const existing = courseMap.get(course.categoryid) ?? [];
    existing.push(course);
    courseMap.set(course.categoryid, existing);
    resultMap.set(course.id, result);

    return result;
  });

  const treeRoot = categoryId
    ? rootCategory
      ? [
          {
            id: rootCategory.id,
            name: rootCategory.name,
            idnumber: rootCategory.idnumber,
            parent: rootCategory.parent,
            coursecount: rootCategory.coursecount,
            children: buildCategoryTree(allCategories.filter((c) => c.id !== categoryId), categoryId, courseMap, resultMap),
            courses: (courseMap.get(categoryId) ?? []).map((course): CourseSummary => {
              const result = resultMap.get(course.id);
              return {
                id: course.id,
                shortname: course.shortname,
                fullname: course.fullname,
                idnumber: course.idnumber ?? "",
                status: result?.status ?? "OK",
                errorCount: result?.errors.length ?? 0,
              };
            }),
          },
        ]
      : buildCategoryTree(allCategories, categoryId, courseMap, resultMap)
    : buildCategoryTree(allCategories, 0, courseMap, resultMap);

  return { results, categoryTree: treeRoot, errorsByField };
}

// ── Content inspection endpoints ─────────────────────────────────────────────

/** Fetches all sections and their modules for a given course. */
export async function getCourseContents(
  moodleUrl: string,
  token: string,
  courseId: number,
): Promise<CourseSection[]> {
  const data = await apiCall<CourseSection[]>({
    moodleUrl,
    token,
    wsfunction: "core_course_get_contents",
    extraParams: { courseid: courseId },
  });
  return Array.isArray(data) ? data : [];
}

/** Fetches the full configuration detail of a single course module (cmid). */
export async function getCourseModule(
  moodleUrl: string,
  token: string,
  cmid: number,
): Promise<CourseModuleDetail> {
  const data = await apiCall<{ cm: CourseModuleDetail }>({
    moodleUrl,
    token,
    wsfunction: "core_course_get_course_module",
    extraParams: { cmid },
  });
  return data.cm;
}

/** Fetches a single course by its numeric ID. Throws if not found. */
export async function getCourseById(
  moodleUrl: string,
  token: string,
  courseId: number,
): Promise<MoodleCourse> {
  const data = await apiCall<{ courses?: MoodleCourse[] }>({
    moodleUrl,
    token,
    wsfunction: "core_course_get_courses_by_field",
    extraParams: { field: "id", value: courseId },
  });
  const course = data.courses?.[0];
  if (!course) {
    throw new Error(`Curso con ID ${courseId} no encontrado en Moodle`);
  }
  return course;
}

/** Returns the direct child categories of a given parent category. */
export async function getCategoriesByParent(
  moodleUrl: string,
  token: string,
  parentId: number,
): Promise<MoodleCategory[]> {
  return getDirectSubcategories(moodleUrl, token, parentId);
}

// ── Número ID del curso ───────────────────────────────────────────────────────
// El idnumber es SIEMPRE una cadena, de extremo a extremo. Nunca se convierte a
// número: «00123» y «123» son dos Números ID distintos, y una conversión
// `Number(valor)` los confunde sin que Moodle devuelva ningún error. Las rutas
// genéricas update-course y update-courses-batch cometen justo ese error con
// cualquier valor formado solo por dígitos; no se deben usar para este campo.

/** Cursos cuyo Número ID coincide con `idnumber`, con la comparación de la base
 *  de datos (en MySQL con colación _ci no distingue mayúsculas).
 *
 *  Solo devuelve cursos que el token puede ver: un curso oculto que ya tenga el
 *  valor no aparece, así que esta consulta no sustituye a la verificación. */
export async function getCoursesByUniqueField(
  moodleUrl: string,
  token: string,
  field: "idnumber" | "shortname",
  value: string,
): Promise<MoodleCourse[]> {
  const data = await apiCallPost<{ courses?: MoodleCourse[] }>({
    moodleUrl,
    token,
    wsfunction: "core_course_get_courses_by_field",
    params: { field, value },
  });
  return data.courses ?? [];
}

/** Varios cursos por id en una sola llamada (field=ids). */
export async function getCoursesByIds(
  moodleUrl: string,
  token: string,
  courseIds: number[],
): Promise<MoodleCourse[]> {
  const data = await apiCallPost<{ courses?: MoodleCourse[] }>({
    moodleUrl,
    token,
    wsfunction: "core_course_get_courses_by_field",
    params: { field: "ids", value: courseIds.join(",") },
  });
  return data.courses ?? [];
}

/** Escribe el Número ID, el nombre corto o ambos con core_course_update_courses.
 *  Solo envía `id` y los campos recibidos: ningún otro viaja en la petición.
 *  Los dos van en la misma llamada porque Moodle valida ambos antes de guardar.
 *
 *  Moodle tiene dos vías de fallo y ninguna puede pasar por éxito:
 *  - excepción (token inválido, función no habilitada en el servicio): se lanza
 *    como MoodleApiError con su errorcode;
 *  - HTTP 200 con `warnings[]`: update_courses captura la excepción de cada curso
 *    y la devuelve como warning (`courseidnumbertaken`, `shortnametaken`, `nopermissions`…). Se
 *    devuelven tal cual y quien llama trata cualquier warning como fallo.
 *
 *  Devuelve `null` si la respuesta no trae `warnings`: no es un éxito, es una
 *  respuesta que no se reconoce, y solo la relectura del curso puede confirmarla. */
export async function updateCourseCodes(
  moodleUrl: string,
  token: string,
  courseId: number,
  { idnumber, shortname }: { idnumber?: string; shortname?: string },
): Promise<MoodleWarning[] | null> {
  const data = await apiCallPost<{ warnings?: MoodleWarning[] } | null>({
    moodleUrl,
    token,
    wsfunction: "core_course_update_courses",
    params: {
      "courses[0][id]": courseId,
      ...(idnumber !== undefined && { "courses[0][idnumber]": idnumber }),
      ...(shortname !== undefined && { "courses[0][shortname]": shortname }),
    },
  });
  return Array.isArray(data?.warnings) ? data.warnings : null;
}

/** Fetches all page-type activity instances for a course in a single call. */
export async function getPagesByCourse(
  moodleUrl: string,
  token: string,
  courseId: number,
): Promise<MoodlePage[]> {
  const data = await apiCall<{ pages?: MoodlePage[] }>({
    moodleUrl,
    token,
    wsfunction: "mod_page_get_pages_by_courses",
    extraParams: { "courseids[0]": courseId },
  });
  return data.pages ?? [];
}

/** Fetches grade items for a course using a sample user.
 *  The grade book structure (category names, idnumbers) is course-wide and
 *  identical for all enrolled users — any valid userid gives the same result. */
export async function getGradeItems(
  moodleUrl: string,
  token: string,
  courseId: number,
  userId: number,
): Promise<GradeItem[]> {
  const data = await apiCall<{ usergrades?: Array<{ gradeitems?: GradeItem[] }> }>({
    moodleUrl,
    token,
    wsfunction: "gradereport_user_get_grade_items",
    extraParams: { courseid: courseId, userid: userId },
  });
  return data.usergrades?.[0]?.gradeitems ?? [];
}

/** Fetches the grade tree for a course (category names and hierarchy).
 *  Note: core_grades_get_grade_tree returns the tree as a JSON-encoded string,
 *  not as a parsed object — this function handles that transparently. */
export async function getGradeTree(
  moodleUrl: string,
  token: string,
  courseId: number,
): Promise<GradeTreeNode> {
  const raw = await apiCall<GradeTreeNode | string>({
    moodleUrl,
    token,
    wsfunction: "core_grades_get_grade_tree",
    extraParams: { courseid: courseId },
  });
  return typeof raw === "string" ? (JSON.parse(raw) as GradeTreeNode) : raw;
}

/** Fetches all sidebar blocks configured for a course. */
export async function getCourseBlocks(
  moodleUrl: string,
  token: string,
  courseId: number,
): Promise<MoodleBlock[]> {
  const data = await apiCall<{ blocks?: MoodleBlock[] }>({
    moodleUrl,
    token,
    wsfunction: "core_block_get_course_blocks",
    extraParams: { courseid: courseId },
  });
  return data.blocks ?? [];
}

/** Fetches all forum-type activity instances for a course in a single call.
 *  mod_forum_get_forums_by_courses returns a plain array (not wrapped). */
export async function getForumsByCourse(
  moodleUrl: string,
  token: string,
  courseId: number,
): Promise<MoodleForum[]> {
  const data = await apiCall<MoodleForum[]>({
    moodleUrl,
    token,
    wsfunction: "mod_forum_get_forums_by_courses",
    extraParams: { "courseids[0]": courseId },
  });
  return Array.isArray(data) ? data : [];
}

/** Fetches all assignment instances for a course in a single call.
 *  includenotenrolledcourses=1 is required so that admin/manager tokens that
 *  are not enrolled in the course still receive the assignments list. */
export async function getAssignmentsByCourse(
  moodleUrl: string,
  token: string,
  courseId: number,
): Promise<MoodleAssignment[]> {
  const data = await apiCall<{ courses?: Array<{ id: number; assignments: MoodleAssignment[] }> }>({
    moodleUrl,
    token,
    wsfunction: "mod_assign_get_assignments",
    extraParams: { "courseids[0]": courseId, includenotenrolledcourses: 1 },
  });
  return data.courses?.[0]?.assignments ?? [];
}

/** Participantes de un curso con sus roles, sin recortes.
 *
 *  No se envia `userfields`: el payload por defecto ya incluye `roles[]`, y
 *  acotar los campos obliga a listar `roles` explicitamente o se pierde.
 *
 *  Distinta de `getEnrolledUsers`, que acota a docentes, tope de 200 y un
 *  `userfields` sin `username`. Esta devuelve el curso completo. */
export async function getEnrolledUsersWithRoles(
  moodleUrl: string,
  token: string,
  courseId: number,
): Promise<MoodleEnrolledUser[]> {
  const data = await apiCall<MoodleEnrolledUser[]>({
    moodleUrl,
    token,
    wsfunction: "core_enrol_get_enrolled_users",
    extraParams: { courseid: courseId },
  });

  return Array.isArray(data) ? data : [];
}

/** Participantes de un curso filtrados por rol.
 *  roleId 3 = editingteacher, 4 = teacher, 5 = student. Omitir = todos.
 *
 *  El filtro se aplica en codigo a proposito: core_enrol_get_enrolled_users solo
 *  admite las opciones withcapability, groupid, onlyactive, onlysuspended,
 *  userfields, limitfrom, limitnumber, sortby y sortdirection, e ignora en
 *  silencio cualquier otra. Pasar `roleid` como opcion devolvia el curso
 *  completo sin filtrar (verificado en el curso 32776: 28 participantes con y
 *  sin filtro de rol).
 *
 *  Si el token no puede ver los roles, `roles` llega ausente y el resultado es
 *  vacio. Es el fallo seguro: antes devolvia a todos los participantes. */
export async function getEnrolledUsersByRole(
  moodleUrl: string,
  token: string,
  courseId: number,
  roleId?: number,
): Promise<MoodleEnrolledUser[]> {
  const users = await getEnrolledUsersWithRoles(moodleUrl, token, courseId);
  if (roleId === undefined) return users;

  return users.filter((user) => user.roles?.some((role) => role.roleid === roleId));
}

/** Teacher role shortnames recognised across Moodle installations. */
const TEACHER_ROLE_SHORTNAMES = new Set([
  "editingteacher",
  "teacher",
  "manager",
  "coursecreator",
]);

/** Fetches only teacher-role users for a course.
 *  Fetches all active enrolled users (up to `fetchLimit`) and filters
 *  client-side by role shortname, because the server-side `roleid` option
 *  is not reliably honoured by all Moodle installations. */
export async function getEnrolledUsers(
  moodleUrl: string,
  token: string,
  courseId: number,
  options: { roleId?: number; limit?: number } = {},
): Promise<MoodleEnrolledUser[]> {
  const fetchLimit = 200;

  const extraParams: Record<string, string | number> = {
    courseid: courseId,
    "options[0][name]": "onlyactive",
    "options[0][value]": "1",
    "options[1][name]": "limitnumber",
    "options[1][value]": fetchLimit,
    "options[2][name]": "userfields",
    "options[2][value]": "id,fullname,email,idnumber,roles",
  };

  const data = await apiCall<MoodleEnrolledUser[]>({
    moodleUrl,
    token,
    wsfunction: "core_enrol_get_enrolled_users",
    extraParams,
  });

  const all = Array.isArray(data) ? data : [];

  if (options.roleId === undefined) return all;

  const teachers = all.filter(
    (u) =>
      Array.isArray(u.roles) &&
      u.roles.some((r) => TEACHER_ROLE_SHORTNAMES.has(r.shortname)),
  );

  const limit = options.limit;
  return limit !== undefined ? teachers.slice(0, limit) : teachers;
}

/** Fetches discussions for a specific forum.
 *  Returns only the first page (up to perpage items) to check existence. */
export async function getForumDiscussions(
  moodleUrl: string,
  token: string,
  forumId: number,
  perpage = 1,
): Promise<MoodleForumDiscussion[]> {
  const data = await apiCall<{ discussions?: MoodleForumDiscussion[] }>({
    moodleUrl,
    token,
    wsfunction: "mod_forum_get_forum_discussions",
    extraParams: { forumid: forumId, page: 0, perpage },
  });
  return data.discussions ?? [];
}

/** Fetches all quiz instances for a course in a single call. */
export async function getQuizzesByCourse(
  moodleUrl: string,
  token: string,
  courseId: number,
): Promise<MoodleQuiz[]> {
  const data = await apiCall<{ quizzes?: MoodleQuiz[] }>({
    moodleUrl,
    token,
    wsfunction: "mod_quiz_get_quizzes_by_courses",
    extraParams: { "courseids[0]": courseId },
  });
  return data.quizzes ?? [];
}

/** Número de matrículas de un curso, con core_enrol_get_enrolled_users.
 *
 *  Pide `userfields=id` a propósito: para contar basta el id, y así los nombres,
 *  correos y documentos de los participantes no pasan por la aplicación. Por eso
 *  no reutiliza las funciones de participantes, que necesitan `roles[]`.
 *
 *  Sin `onlyactive` cuenta todas las matrículas, suspendidas y fuera de fechas
 *  incluidas: coincide con la página Participantes sin filtros y solo exige
 *  moodle/course:viewparticipants (onlyactive exigiría además
 *  moodle/course:enrolreview). */
export async function countCourseEnrolments(moodleUrl: string, token: string, courseId: number): Promise<number> {
  const data = await apiCallPost<unknown>({
    moodleUrl,
    token,
    wsfunction: "core_enrol_get_enrolled_users",
    params: {
      courseid: courseId,
      "options[0][name]": "userfields",
      "options[0][value]": "id",
    },
  });

  if (!Array.isArray(data)) {
    throw new Error("Moodle no devolvió la lista de matriculados del curso");
  }
  return data.length;
}

// ── Enrolment (matrículas) endpoints ──────────────────────────────────────────

/** Busca usuarios por un campo soportado por core_user_get_users_by_field.
 *  Nota: esta función web SOLO admite id, idnumber, username y email
 *  (NO admite fullname). Para nombre completo usar searchUsersByFullname. */
export async function getUserByField(
  moodleUrl: string,
  token: string,
  field: Exclude<UserSearchField, "fullname">,
  value: string,
): Promise<MoodleUser[]> {
  const data = await apiCall<MoodleUser[]>({
    moodleUrl,
    token,
    wsfunction: "core_user_get_users_by_field",
    extraParams: { field, "values[0]": value },
  });
  return Array.isArray(data) ? data : [];
}

/** Máximo de valores por llamada a core_user_get_users_by_field.
 *  apiCall usa GET, así que hay que acotar el largo de la URL. */
const BULK_USER_CHUNK = 50;

/** Normaliza un identificador para comparar entrada del usuario contra Moodle. */
export function normalizeUserKey(value: string): string {
  return value.trim().toLowerCase();
}

function userFieldValue(user: MoodleUser, field: BulkUserField): string {
  if (field === "idnumber") return user.idnumber ?? "";
  if (field === "username") return user.username;
  return user.email;
}

export interface BulkUserLookup {
  /** Usuarios indexados por el valor del campo, normalizado */
  byKey: Map<string, MoodleUser[]>;
  /** Usuarios devueltos por Moodle que no traían el campo consultado.
   *  Sucede cuando el token no puede ver ese dato (típico con idnumber):
   *  sin él no hay forma de emparejarlos con la lista ingresada. */
  unindexed: number;
}

/** Resuelve muchos usuarios a la vez por idnumber, username o email.
 *  core_user_get_users_by_field admite values[0..n], pero no garantiza el orden
 *  ni devuelve los valores sin coincidencia: por eso el resultado se indexa por
 *  el valor del campo normalizado. Un mismo valor puede devolver más de un
 *  usuario (idnumbers duplicados), así que el mapa guarda listas. */
export async function getUsersByFieldMany(
  moodleUrl: string,
  token: string,
  field: BulkUserField,
  values: string[],
): Promise<BulkUserLookup> {
  const byKey = new Map<string, MoodleUser[]>();
  let unindexed = 0;

  for (let i = 0; i < values.length; i += BULK_USER_CHUNK) {
    const slice = values.slice(i, i + BULK_USER_CHUNK);
    const extraParams: Record<string, string | number> = { field };
    slice.forEach((value, index) => {
      extraParams[`values[${index}]`] = value;
    });

    const data = await apiCall<MoodleUser[]>({
      moodleUrl,
      token,
      wsfunction: "core_user_get_users_by_field",
      extraParams,
    });

    for (const user of Array.isArray(data) ? data : []) {
      const key = normalizeUserKey(userFieldValue(user, field));
      if (!key) {
        unindexed += 1;
        continue;
      }
      const existing = byKey.get(key);
      if (existing) existing.push(user);
      else byKey.set(key, [user]);
    }
  }

  return { byKey, unindexed };
}

/** Busca usuarios por nombre completo usando core_user_get_users (búsqueda parcial).
 *  - Con 2+ palabras: firstname = primera palabra AND lastname = última (AND, parcial).
 *  - Con 1 palabra: busca esa palabra en firstname o lastname y combina resultados. */
export async function searchUsersByFullname(
  moodleUrl: string,
  token: string,
  value: string,
): Promise<MoodleUser[]> {
  const runCriteria = async (criteria: Record<string, string>): Promise<MoodleUser[]> => {
    const extraParams: Record<string, string | number> = {};
    Object.entries(criteria).forEach(([key, val], i) => {
      extraParams[`criteria[${i}][key]`] = key;
      extraParams[`criteria[${i}][value]`] = val;
    });
    const data = await apiCall<{ users?: MoodleUser[] }>({
      moodleUrl,
      token,
      wsfunction: "core_user_get_users",
      extraParams,
    });
    return data.users ?? [];
  };

  const tokens = value.trim().split(/\s+/).filter(Boolean);

  if (tokens.length >= 2) {
    return runCriteria({ firstname: tokens[0], lastname: tokens[tokens.length - 1] });
  }

  const term = tokens[0] ?? value.trim();
  const [byFirst, byLast] = await Promise.all([
    runCriteria({ firstname: term }),
    runCriteria({ lastname: term }),
  ]);

  const merged = new Map<number, MoodleUser>();
  for (const u of [...byFirst, ...byLast]) merged.set(u.id, u);
  return Array.from(merged.values());
}

/** Devuelve los cursos en los que un usuario está matriculado.
 *  Por defecto Moodle cuenta los matriculados de CADA curso (returnusercount=1),
 *  lo que con usuarios en muchos cursos puede tardar más que el timeout.
 *  Se desactiva ese conteo; si la versión de Moodle no admite el parámetro,
 *  se reintenta sin él. */
export async function getUserCourses(
  moodleUrl: string,
  token: string,
  userId: number,
  options: { timeoutMs?: number } = {},
): Promise<MoodleUserCourse[]> {
  const call = (extraParams: Record<string, string | number>) =>
    apiCall<MoodleUserCourse[]>({
      moodleUrl,
      token,
      wsfunction: "core_enrol_get_users_courses",
      extraParams,
      timeoutMs: options.timeoutMs,
    });

  let data: MoodleUserCourse[];
  try {
    data = await call({ userid: userId, returnusercount: 0 });
  } catch (err) {
    const message = err instanceof Error ? err.message.toLowerCase() : "";
    if (!message.includes("invalid parameter") && !message.includes("invalidparameter")) throw err;
    data = await call({ userid: userId });
  }
  return Array.isArray(data) ? data : [];
}

/** Matricula uno o varios usuarios usando enrol_manual_enrol_users.
 *  La llamada es atómica en Moodle: si una matrícula falla, lanza excepción
 *  y ninguna del lote se aplica. El caller decide la estrategia de reintento. */
export async function enrolUsers(
  moodleUrl: string,
  token: string,
  enrolments: EnrolmentData[],
): Promise<void> {
  const params: Record<string, string | number> = {};
  enrolments.forEach((e, i) => {
    params[`enrolments[${i}][roleid]`] = e.roleid;
    params[`enrolments[${i}][userid]`] = e.userid;
    params[`enrolments[${i}][courseid]`] = e.courseid;
    if (e.timestart !== undefined) params[`enrolments[${i}][timestart]`] = e.timestart;
    if (e.timeend !== undefined) params[`enrolments[${i}][timeend]`] = e.timeend;
    if (e.suspend !== undefined) params[`enrolments[${i}][suspend]`] = e.suspend;
  });

  await apiCallPost<unknown>({
    moodleUrl,
    token,
    wsfunction: "enrol_manual_enrol_users",
    params,
  });
}

/** Desmatricula uno o varios usuarios usando enrol_manual_unenrol_users. */
export async function unenrolUsers(
  moodleUrl: string,
  token: string,
  enrolments: UnenrolmentData[],
): Promise<void> {
  const params: Record<string, string | number> = {};
  enrolments.forEach((e, i) => {
    params[`enrolments[${i}][userid]`] = e.userid;
    params[`enrolments[${i}][courseid]`] = e.courseid;
  });

  await apiCallPost<unknown>({
    moodleUrl,
    token,
    wsfunction: "enrol_manual_unenrol_users",
    params,
  });
}

// ── Asignación de roles en contexto de curso ─────────────────────────────────

function paramsDeRoles(clave: string, asignaciones: RoleAssignmentData[]): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  asignaciones.forEach((a, i) => {
    params[`${clave}[${i}][roleid]`] = a.roleid;
    params[`${clave}[${i}][userid]`] = a.userid;
    params[`${clave}[${i}][contextlevel]`] = "course";
    params[`${clave}[${i}][instanceid]`] = a.courseid;
  });
  return params;
}

/** Asigna roles en contexto de curso (core_role_assign_roles).
 *  No matricula: el usuario ya debe estar inscrito en el curso. */
export async function assignRoles(
  moodleUrl: string,
  token: string,
  asignaciones: RoleAssignmentData[],
): Promise<void> {
  await apiCallPost<unknown>({
    moodleUrl,
    token,
    wsfunction: "core_role_assign_roles",
    params: paramsDeRoles("assignments", asignaciones),
  });
}

/** Retira asignaciones de rol en contexto de curso (core_role_unassign_roles).
 *  No desmatricula: el usuario sigue inscrito, solo pierde el rol.
 *
 *  Moodle rechaza retirar una asignación creada por un plugin de matriculación
 *  (las que tienen `component` en role_assignments) y no hay forma de saberlo
 *  antes de intentarlo: el error llega como excepción de esta llamada. */
export async function unassignRoles(
  moodleUrl: string,
  token: string,
  asignaciones: RoleAssignmentData[],
): Promise<void> {
  await apiCallPost<unknown>({
    moodleUrl,
    token,
    wsfunction: "core_role_unassign_roles",
    params: paramsDeRoles("unassignments", asignaciones),
  });
}
