export interface MoodleCategory {
  id: number;
  name: string;
  idnumber: string;
  description: string;
  parent: number;
  coursecount: number;
  visible: number;
  depth: number;
  path: string;
}

export interface MoodleCourseFormatOption {
  name: string;
  value: string;
}

export interface MoodleCourseCustomField {
  name: string;
  shortname: string;
  type: string;
  valueraw: string;
  value: string;
}

/** Full shape returned by core_course_get_courses / core_course_get_courses_by_field */
export interface MoodleCourse {
  // ── Required fields ─────────────────────────────────────────────────────────
  id: number;
  shortname: string;
  categoryid: number;
  fullname: string;
  displayname: string;
  summary: string;
  summaryformat: number;       // 1=HTML, 0=MOODLE, 2=PLAIN, 4=MARKDOWN
  format: string;              // weeks, topics, social, site, onetopic…
  startdate: number;
  enddate: number;
  showactivitydates: number;
  showcompletionconditions: number;

  // ── Optional fields ──────────────────────────────────────────────────────────
  idnumber?: string;
  categorysortorder?: number;
  showgrades?: number;         // 1=shown, 0=hidden
  newsitems?: number;
  /** @deprecated use courseformatoptions */
  numsections?: number;
  maxbytes?: number;
  showreports?: number;        // 1=shown, 0=hidden
  visible?: number;            // 1=available, 0=not available
  /** @deprecated use courseformatoptions */
  hiddensections?: number;
  groupmode?: number;          // 0=no group, 1=separate, 2=visible
  groupmodeforce?: number;     // 1=yes, 0=no
  defaultgroupingid?: number;
  timecreated?: number;
  timemodified?: number;
  enablecompletion?: number;
  completionnotify?: number;   // 1=yes, 0=no
  lang?: string;
  forcetheme?: string;
  courseformatoptions?: MoodleCourseFormatOption[];
  customfields?: MoodleCourseCustomField[];

  // ── Image fields (not in core spec but returned by some endpoints) ───────────
  /** Direct image URL — Moodle 3.6+ via core_course_get_courses_by_field */
  courseimage?: string;
  /** Overview files (older Moodle versions) */
  overviewfiles?: Array<{ fileurl: string; mimetype?: string }>;
}

/** Dynamic set of field → expected-value pairs. Only active fields are included. */
export type ValidationRules = Record<string, string | number | boolean>;

export interface CourseError {
  field: string;
  expected: string | number | boolean;
  actual: string | number | null | undefined;
}

export interface CourseValidationResult {
  id: number;
  shortname: string;
  fullname: string;
  idnumber: string;
  categoryId: number;
  categoryName: string;
  // ── Configuración general ────────────────────────────────────────────────────
  visible: number;
  format: string;
  maxbytes: number;
  enablecompletion: number;
  lang: string;
  startdate: number;
  enddate: number;
  forcetheme: string;
  summaryformat: number;
  // ── Configuración de apariencia ──────────────────────────────────────────────
  newsitems: number;
  showgrades: number;
  showreports: number;
  showactivitydates: number;
  showcompletionconditions: number;
  // ── Configuración de grupos ──────────────────────────────────────────────────
  groupmode: number;
  groupmodeforce: number;
  defaultgroupingid: number;
  // ── Finalización ────────────────────────────────────────────────────────────
  completionnotify: number;
  // ── Estado de validación ─────────────────────────────────────────────────────
  status: "OK" | "FAIL";
  errors: CourseError[];
  /** Direct URL to the course in Moodle: {moodleUrl}/course/view.php?id={id} */
  courseUrl: string;
  /** Resolved overview image URL (undefined if none available) */
  overviewImageUrl?: string;
}

export interface CourseSummary {
  id: number;
  shortname: string;
  fullname: string;
  idnumber: string;
  status: "OK" | "FAIL";
  errorCount: number;
}

export interface CategoryNode {
  id: number;
  name: string;
  idnumber: string;
  parent: number;
  coursecount: number;
  children: CategoryNode[];
  courses: CourseSummary[];
}

export interface RevisionCursosResponse {
  total: number;
  ok: number;
  fallos: number;
  errorsByField: Record<string, number>;
  results: CourseValidationResult[];
  categoryTree: CategoryNode[];
  message?: string;
}

// ── Content Validation Types ─────────────────────────────────────────────────

export interface CourseSection {
  id: number;
  name: string;
  visible: number;
  summary: string;
  section: number;
  hiddenbynumsections: number;
  uservisible: boolean;
  modules: CourseModule[];
}

export interface ModuleContent {
  /** "file" for uploaded files, "url" for external links */
  type: string;
  filename: string;
  fileurl: string;
  mimetype?: string;
  filesize?: number;
}

export interface CourseModule {
  id: number;
  name: string;
  instance: number;
  contextid: number;
  visible: number;
  uservisible: boolean;
  visibleoncoursepage: number;
  modname: string;
  modplural?: string;
  onclick?: string;
  completion: number;
  availability: string | null;
  idnumber?: string;
  contents?: ModuleContent[];
  /** HTML content of the module. Present for "label" (text and media) modules. */
  description?: string;
}

export interface CourseModuleDetail {
  id: number;
  course: number;
  name: string;
  idnumber: string;
  visible: number;
  visibleoncoursepage: number;
  /** 0 = no groups, 1 = separate groups, 2 = visible groups */
  groupmode?: number;
  /** 0 = none, 1 = manual, 2 = automatic */
  completion?: number;
  /** 1 if "view activity" is required for completion */
  completionview?: number;
  /** Non-null when "receive a grade" is enabled for completion */
  completiongradeitemnumber?: number | null;
  /** 1 if passing grade is required for completion */
  completionpassgrade?: number;
  /** JSON-encoded access restriction rules, null if none */
  availability?: string | null;
}

export interface MoodlePage {
  id: number;
  course: number;
  name: string;
  intro: string;
  content: string;
  contentformat: number;
  timemodified: number;
}

export interface MoodleForum {
  id: number;
  course: number;
  name: string;
  /** "general" | "news" | "single" | "eachuser" | "blog" | "qanda" */
  type: string;
  intro: string;
  cmid: number;
  timemodified: number;
  // Additional fields returned by mod_forum_get_forums_by_courses
  forcesubscribe?: number;
  /** 0 = no rating; otherwise an aggregate type */
  assessed?: number;
  /** Positive = max points; negative = scale ID; 0 = no rating */
  scale?: number;
  maxbytes?: number;
  maxattachments?: number;
  completiondiscussions?: number;
  completionreplies?: number;
}

// ── Activity Settings API types ───────────────────────────────────────────────

export interface MoodleAssignmentConfig {
  plugin: string;
  subtype: string;
  name: string;
  value: string;
}

export interface MoodleAssignment {
  id: number;
  cmid: number;
  course: number;
  name: string;
  /** Maximum grade (positive) or scale ID (negative) */
  grade: number;
  teamsubmission: number;
  duedate: number;
  allowsubmissionsfromdate: number;
  submissiondrafts: number;
  sendnotifications: number;
  requiresubmissionstatement: number;
  blindmarking: number;
  maxattempts: number;
  completionsubmit: number;
  configs?: MoodleAssignmentConfig[];
}

export interface MoodleQuiz {
  id: number;
  /** cmid */
  coursemodule: number;
  course: number;
  name: string;
  timeopen: number;
  timeclose: number;
  timelimit: number;
  attempts: number;
  grademethod: number;
  questionsperpage: number;
  shuffleanswers: number;
  preferredbehaviour: string;
  overduehandling: string;
  graceperiod: number;
  completionpass: number;
  /** Maximum grade for the quiz */
  grade: number;
}

export interface ValidationCheck {
  passed: boolean;
  expected: string | number | boolean;
  actual: string | number | boolean | null;
  label: string;
}

export interface ProfessorPageChecks {
  visible: ValidationCheck;
  visibleOnCoursePage: ValidationCheck;
  hasName: ValidationCheck;
  idnumber: ValidationCheck;
  hasContent: ValidationCheck;
}

export interface ForumChecks {
  visible: ValidationCheck;
  visibleOnCoursePage: ValidationCheck;
  idnumber: ValidationCheck;
  forumType: ValidationCheck;
}

export interface MeetingChecks {
  visible: ValidationCheck;
  userVisible: ValidationCheck;
  visibleOnCoursePage: ValidationCheck;
  modplural: ValidationCheck;
}

export interface AttendanceChecks {
  visible: ValidationCheck;
  userVisible: ValidationCheck;
  visibleOnCoursePage: ValidationCheck;
}

export interface MicrocurriculumChecks {
  visible: ValidationCheck;
  userVisible: ValidationCheck;
  visibleOnCoursePage: ValidationCheck;
  hasDocument: ValidationCheck;
}

export interface SectionDateCheck {
  /** Course section id (used to build the edit-section URL in Moodle) */
  sectionId: number;
  sectionNumber: number;
  sectionName: string;
  hasStartDate: ValidationCheck;
  hasEndDate: ValidationCheck;
  passed: boolean;
}

export interface GradeTreeNode {
  id: string;
  name: string;
  iscategory: boolean;
  haschildcategories?: boolean;
  children: GradeTreeNode[] | null;
}

export interface GradebookCategoryCheck {
  expectedName: string;
  found: boolean;
  categoryId: string | null;
  exists: ValidationCheck;
  emptyChildren: ValidationCheck;
  passed: boolean;
}

/** Rol de un usuario tal como lo devuelve core_enrol_get_enrolled_users.
 *  `name` viene vacio cuando el rol no se renombro en el curso; en ese caso
 *  Moodle solo entrega `shortname`. La identidad real es siempre `roleid`. */
export interface MoodleUserRole {
  roleid: number;
  name: string;
  shortname: string;
  sortorder: number;
}

export interface MoodleEnrolledUser {
  id: number;
  username: string;
  firstname: string;
  lastname: string;
  fullname: string;
  email: string;
  idnumber?: string;
  /** Ausente si el token no puede ver los roles de los participantes. */
  roles?: MoodleUserRole[];
}

export interface MoodleForumDiscussion {
  id: number;
  name: string;
  userid: number;
}

export interface GradeItemGrade {
  userid: number;
  /** Grade value as a string (e.g. "4.50000") or null/"-" when ungraded */
  grade: string | null;
  locked: boolean;
  hidden: boolean;
  feedback?: string | null;
  feedbackformat?: number;
}

export interface GradeItem {
  id: number;
  itemname: string | null;
  itemtype: string;
  itemmodule: string | null;
  idnumber: string;
  categoryid: number | null;
  /** For category items: the grade_categories.id this item represents (its own category id).
   *  For activity/mod items: the activity instance id (assign.id, quiz.id, etc.).
   *  Use categoryItem.iteminstance to match against activity items' `categoryid`. */
  iteminstance?: number;
  grademin?: number;
  grademax?: number;
  /** Pass grade (e.g. 3.0) */
  gradepass?: number;
  cmid?: number;
  /** Grade values for the requested user(s) */
  grades?: GradeItemGrade[];
  /** Normalized weight of this item in its parent category (0–1). May be null if not applicable. */
  weightraw?: number | null;
  /** Percentage contribution to the course grade. May be null. */
  percentageraw?: number | null;
}

export interface GradeCategoryItem {
  itemId: number;
  itemname: string;
  idnumber: string;
  hasIdnumber: ValidationCheck;
}

export interface MoodleBlock {
  instanceid: number;
  name: string;
  region: string;
  weight: number;
  visible: boolean;
}

/** One ValidationCheck per required block name */
export type BlocksChecks = Record<string, ValidationCheck>;

// ── Activity Settings check types ─────────────────────────────────────────────

export interface AssignActivityChecks {
  grade: ValidationCheck;               // Puntuación máxima = 5
  teamSubmission: ValidationCheck;       // Sin entrega por grupos
  dueDate: ValidationCheck;             // Sin fecha de entrega
  allowSubmissionsFrom: ValidationCheck; // Sin fecha de inicio de entregas
  completionSubmit: ValidationCheck;     // Finalización: debe entregar
  completionView: ValidationCheck;       // Finalización automática activada
  maxFiles: ValidationCheck;             // Máx. archivos = 3
  maxFileSize: ValidationCheck;          // Tamaño máximo de archivo = 5 MB
  fileTypesList: ValidationCheck;        // Tipos de archivo = *
  feedbackComments: ValidationCheck;     // Retroalimentación: Comentarios
  feedbackPdf: ValidationCheck;          // Retroalimentación: Anotaciones PDF
  feedbackFile: ValidationCheck;         // Retroalimentación: Archivos
  feedbackOffline: ValidationCheck;      // Retroalimentación: Hoja offline
  gradePass: ValidationCheck;            // Calificación para aprobar: 3,0
}

export interface AssignActivityCheck {
  cmid: number;
  name: string;
  checks: AssignActivityChecks;
  passed: boolean;
}

export interface QuizActivityChecks {
  completionView: ValidationCheck;     // Finalización: Ver la actividad
  completionGrade: ValidationCheck;    // Recibir una calificación: Cualquier calificación
  accessRestrictions: ValidationCheck; // Restricciones de acceso: Ninguno
  groupMode: ValidationCheck;          // Modo de grupo: No hay grupos
  preferredBehaviour: ValidationCheck; // Comportamiento: retroalimentación diferida
}

/** Non-validated info displayed for quizzes (informational only) */
export interface QuizActivityInfo {
  /** Open date as unix seconds; 0 = no date set */
  timeOpen: number;
  /** Close date as unix seconds; 0 = no date set */
  timeClose: number;
}

export interface QuizActivityCheck {
  cmid: number;
  name: string;
  checks: QuizActivityChecks;
  info: QuizActivityInfo;
  passed: boolean;
}

export interface ForumActivityChecks {
  maxFileSize: ValidationCheck;       // Tamaño máximo del archivo adjunto = 5 MB
  maxAttachments: ValidationCheck;    // Máximo de archivos adjuntos = 3
  groupMode: ValidationCheck;         // Modo de grupo: No hay grupos
  completionView: ValidationCheck;    // Finalización: Ver la actividad
}

/** Non-validated info displayed for forums (informational only) */
export interface ForumActivityInfo {
  forumType: string;
  /** 0 = no rating; otherwise an aggregate type */
  assessed: number;
  /** Positive = max points; negative = scale ID; 0 = no rating */
  scale: number;
  /** JSON-encoded access restriction rules, null if none */
  availability: string | null;
}

export interface ForumActivityCheck {
  cmid: number;
  name: string;
  checks: ForumActivityChecks;
  info: ForumActivityInfo;
  passed: boolean;
}

export interface ActivitySettingsResult {
  assignments: AssignActivityCheck[];
  quizzes: QuizActivityCheck[];
  forums: ForumActivityCheck[];
  error?: string;
  passed: boolean;
}

export interface CourseContentValidationResult {
  courseId: number;
  courseName: string;
  courseFormat: string;
  totalSections: number;
  /** Total enrolled people in the course (all roles); null if unavailable */
  enrolledCount: number | null;
  presentationSection: number;
  professorPage: {
    found: boolean;
    cmid: number | null;
    checks: ProfessorPageChecks;
    contentHtml: string | null;
    passed: boolean;
  };
  consultationForum: {
    found: boolean;
    cmid: number | null;
    checks: ForumChecks;
    passed: boolean;
  };
  meeting: {
    found: boolean;
    cmid: number | null;
    checks: MeetingChecks;
    passed: boolean;
  };
  attendance: {
    found: boolean;
    cmid: number | null;
    checks: AttendanceChecks;
    passed: boolean;
  };
  microcurriculum: {
    found: boolean;
    cmid: number | null;
    checks: MicrocurriculumChecks;
    fileUrl: string | null;
    passed: boolean;
  };
  blocks: {
    checks: BlocksChecks;
    passed: boolean;
  };
  sectionDates: {
    /** Only visible sections with section.section > 0 */
    sections: SectionDateCheck[];
    passed: boolean;
  };
  gradebook: {
    /** From core_grades_get_grade_tree: name exists + children null per EFC */
    categories: GradebookCategoryCheck[];
    /** From gradereport_user_get_grade_items: all category items with idnumber check */
    categoryItems: GradeCategoryItem[];
    /** From gradereport_user_get_grade_items: one check per required EFC code */
    efcChecks: Record<string, ValidationCheck>;
    /** Set when any grade endpoint was unavailable */
    error?: string;
    passed: boolean;
  };
  activitySettings: ActivitySettingsResult;
  /** Direct URL to the course in Moodle: {moodleUrl}/course/view.php?id={courseId} */
  courseUrl: string;
  passed: boolean;
}

export interface BatchValidationResult {
  categoryId: number;
  categoryName: string;
  totalCourses: number;
  passed: number;
  failed: number;
  results: CourseContentValidationResult[];
  executionTimeMs: number;
}

// ── Enrolment (matrículas) types ──────────────────────────────────────────────

/** Campo por el que se puede buscar un usuario en core_user_get_users_by_field */
export type UserSearchField = "idnumber" | "username" | "email" | "fullname";

/** Shape devuelto por core_user_get_users_by_field */
export interface MoodleUser {
  id: number;
  username: string;
  firstname: string;
  lastname: string;
  fullname: string;
  email: string;
  idnumber?: string;
  /** URL pública de la foto de perfil */
  profileimageurl?: string;
  profileimageurlsmall?: string;
}

/** Curso devuelto por core_enrol_get_users_courses (shape reducido) */
export interface MoodleUserCourse {
  id: number;
  shortname: string;
  fullname: string;
  idnumber?: string;
  visible?: number;
}

/** Resultado de la búsqueda de usuario para el panel de matrículas */
export interface UserSearchResponse {
  found: boolean;
  user?: MoodleUser;
  /** Cantidad de cursos en los que el usuario ya está matriculado
   *  (null si Moodle no respondió a tiempo) */
  enrolledCount?: number | null;
  /** Criterio usado, para mostrar mensajes claros cuando no hay resultados */
  field: UserSearchField;
  value: string;
  message?: string;
}

/** Estado de verificación de un ID de curso ingresado manualmente */
export interface CourseVerificationResult {
  courseId: number;
  found: boolean;
  fullname?: string;
  shortname?: string;
  error?: string;
}

/** Campo admitido por la resolución masiva de usuarios.
 *  core_user_get_users_by_field no admite fullname, por eso se excluye. */
export type BulkUserField = Exclude<UserSearchField, "fullname">;

/** Resultado de resolver un identificador de la lista pegada o del CSV */
export interface UserResolution {
  /** Valor tal como lo ingresó el usuario, para poder reportar los fallos */
  value: string;
  found: boolean;
  /** Usuario resuelto cuando hay una única coincidencia */
  user?: MoodleUser;
  /** true cuando el valor coincide con más de un usuario y hay que desambiguar */
  ambiguous?: boolean;
  /** Candidatos cuando ambiguous = true */
  matches?: MoodleUser[];
}

/** Resultado por usuario de una operación masiva sobre un mismo curso */
export interface UserOutcome {
  userId: number;
  success: boolean;
  error?: string;
}

/** Una matrícula individual para enrol_manual_enrol_users */
export interface EnrolmentData {
  roleid: number;
  userid: number;
  courseid: number;
  /** timestamp unix; 0 = sin límite */
  timestart?: number;
  /** timestamp unix; 0 = sin límite */
  timeend?: number;
  /** 0 = activo, 1 = suspendido */
  suspend?: number;
}

/** Una desmatrícula individual para enrol_manual_unenrol_users */
export interface UnenrolmentData {
  userid: number;
  courseid: number;
}

/** Una asignación de rol en contexto de curso, para core_role_assign_roles
 *  y core_role_unassign_roles. El contextlevel siempre es "course". */
export interface RoleAssignmentData {
  roleid: number;
  userid: number;
  courseid: number;
}

/** Aviso por elemento que devuelven las funciones de escritura de Moodle.
 *  Llega con HTTP 200 y sin excepción: quien lo recibe decide si es un fallo. */
export interface MoodleWarning {
  item?: string;
  itemid?: number;
  warningcode: string;
  message: string;
}

/** Resultado por curso de una operación de (des)matrícula */
export interface EnrolmentResult {
  courseId: number;
  courseName: string;
  success: boolean;
  error?: string;
}

// ── Cursos de una categoría (consulta compartida) ────────────────────────────

/** Curso tal como lo devuelve la consulta por categoría. `idnumber` es siempre
 *  una cadena, copiada sin recortar ni convertir. Las fechas son marcas de
 *  tiempo Unix en segundos; 0 significa «sin fecha». */
export interface CursoDeCategoria {
  id: number;
  fullname: string;
  shortname: string;
  idnumber: string;
  startdate: number;
  enddate: number;
  categoryId: number;
  categoryName: string;
}

/** Resultado de consultar una categoría: una caída no invalida las demás. */
export interface CategoriaConsultada {
  id: number;
  nombre: string;
  ok: boolean;
  totalCursos: number;
  error?: string;
}

export interface CursosDeCategoriaResponse {
  cursos: CursoDeCategoria[];
  categorias: CategoriaConsultada[];
}
