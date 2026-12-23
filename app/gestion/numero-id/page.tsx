"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  ClipboardList,
  Copy,
  FolderTree,
  Hash,
  Loader2,
  Play,
  Settings2,
  TextCursorInput,
} from "lucide-react";

import { Aviso } from "@/components/aviso";
import { CategoryPicker, type CategoriaElegida } from "@/components/moodle/category-picker";
import { AddTextPanel } from "@/components/numero-id/add-text-panel";
import { CopyShortnamePanel } from "@/components/numero-id/copy-shortname-panel";
import { CoursesTable } from "@/components/numero-id/courses-table";
import { ExecutionPanel } from "@/components/numero-id/execution-panel";
import { IdnumberPreview, type ProgresoComprobacion } from "@/components/numero-id/idnumber-preview";
import { SettingsSidebar } from "@/components/settings-sidebar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useMoodleConfig } from "@/hooks/use-moodle-config";
import { consultarCursosDeCategoria } from "@/lib/moodle/cursos-de-categoria-api";
import type { CursosDeCategoriaResponse } from "@/lib/moodle/types";
import { comprobarValores } from "@/lib/numero-id/api";
import type { CambioTexto } from "@/lib/numero-id/anadir-texto";
import { SIN_FILTRO, filtrarFilas, hayFiltro, type FiltroCursos } from "@/lib/numero-id/filtro";
import {
  claveDeComprobacion,
  copiarNombreCorto,
  evaluarLote,
  filasAlcanzadas,
  valoresDe,
  type ModoCopia,
  type Propuestas,
} from "@/lib/numero-id/plan";
import { CAMPOS, type Campo, type ResultadoComprobacion, type ValorPorComprobar } from "@/lib/numero-id/types";
import { normalizarValor } from "@/lib/numero-id/valor";

type Fase = "edicion" | "previsualizar" | "ejecutar";

interface Consulta {
  categoria: CategoriaElegida;
  incluirSubcategorias: boolean;
}

const SIN_PROPUESTAS: Propuestas = { idnumber: new Map(), shortname: new Map() };

const mensajeDe = (err: unknown, porDefecto: string) => (err instanceof Error ? err.message : porDefecto);

export default function NumeroIdCursosPage() {
  const { config, estaConfigurado, recargar } = useMoodleConfig();
  const [ajustesAbiertos, setAjustesAbiertos] = useState(false);

  const [consulta, setConsulta] = useState<Consulta | null>(null);
  const [respuesta, setRespuesta] = useState<CursosDeCategoriaResponse | null>(null);
  const [consultando, setConsultando] = useState(false);
  const [errorConsulta, setErrorConsulta] = useState<string | null>(null);
  const [errorRefresco, setErrorRefresco] = useState<string | null>(null);

  // Propuestas: texto escrito por curso. Selección: lo que se ejecuta.
  const [propuestas, setPropuestas] = useState<Propuestas>(SIN_PROPUESTAS);
  const [editarCorto, setEditarCorto] = useState(false);
  const [seleccion, setSeleccion] = useState<Set<number>>(new Set());
  const [comprobaciones, setComprobaciones] = useState<Map<string, ResultadoComprobacion>>(new Map());
  const [progresoComprobacion, setProgresoComprobacion] = useState<ProgresoComprobacion | null>(null);
  const [filtro, setFiltro] = useState<FiltroCursos>(SIN_FILTRO);
  const [textoAbierto, setTextoAbierto] = useState(false);
  const [copiaAbierta, setCopiaAbierta] = useState(false);
  const [fase, setFase] = useState<Fase>("edicion");
  const previsualizacionRef = useRef<HTMLDivElement>(null);

  const cursos = useMemo(() => respuesta?.cursos ?? [], [respuesta]);
  const porId = useMemo(() => new Map(cursos.map((curso) => [curso.id, curso])), [cursos]);
  const lote = useMemo(
    () => evaluarLote({ cursos, propuestas, seleccion, comprobaciones }),
    [cursos, propuestas, seleccion, comprobaciones],
  );

  const visibles = useMemo(() => filtrarFilas(lote.filas, filtro), [lote.filas, filtro]);
  const cursosVisibles = useMemo(() => visibles.map((fila) => fila.curso), [visibles]);

  const categoriasFallidas = respuesta?.categorias.filter((categoria) => !categoria.ok) ?? [];
  const mostrarCategoria = (respuesta?.categorias.length ?? 0) > 1;

  const consultar = useCallback(
    async (categoria: CategoriaElegida, incluirSubcategorias: boolean) => {
      if (!config) return;
      setConsultando(true);
      setErrorConsulta(null);
      setErrorRefresco(null);

      try {
        const nueva = await consultarCursosDeCategoria(config, categoria.id, incluirSubcategorias);
        // Al consultar por ID el nombre solo se conoce por la respuesta.
        const nombre = nueva.categorias.find(({ id }) => id === categoria.id)?.nombre ?? categoria.nombre;
        setRespuesta(nueva);
        setConsulta({ categoria: { ...categoria, nombre }, incluirSubcategorias });
        setPropuestas(SIN_PROPUESTAS);
        setEditarCorto(false);
        setSeleccion(new Set());
        setComprobaciones(new Map());
        setFiltro(SIN_FILTRO);
        setFase("edicion");
      } catch (err) {
        setRespuesta(null);
        setConsulta(null);
        setErrorConsulta(mensajeDe(err, "Error inesperado al consultar los cursos"));
      } finally {
        setConsultando(false);
      }
    },
    [config],
  );

  /** Tras ejecutar, la tabla debe mostrar lo que hay en Moodle. Las filas que
   *  ya tienen su valor pierden la propuesta y la selección; las que fallaron
   *  las conservan para reintentar. */
  const refrescar = useCallback(async () => {
    if (!config || !consulta) return;
    setComprobaciones(new Map());

    try {
      const nueva = await consultarCursosDeCategoria(config, consulta.categoria.id, consulta.incluirSubcategorias);
      const actuales = new Map(nueva.cursos.map((curso) => [curso.id, curso]));
      const pendientesDe = (campo: Campo) =>
        new Map(
          [...propuestas[campo]].filter(([id, valor]) => {
            const actual = actuales.get(id);
            return actual !== undefined && normalizarValor(valor) !== actual[campo];
          }),
        );
      const pendientes = { idnumber: pendientesDe("idnumber"), shortname: pendientesDe("shortname") };
      setRespuesta(nueva);
      setPropuestas(pendientes);
      setSeleccion((previa) => new Set([...previa].filter((id) => CAMPOS.some((campo) => pendientes[campo].has(id)))));
      setErrorRefresco(null);
    } catch (err) {
      setErrorRefresco(mensajeDe(err, "Error inesperado al volver a consultar los cursos"));
    }
  }, [config, consulta, propuestas]);

  const cambiarPropuesta = useCallback(
    (campo: Campo, courseId: number, valor: string) => {
      setPropuestas((previas) => ({ ...previas, [campo]: new Map(previas[campo]).set(courseId, valor) }));
      const curso = porId.get(courseId);
      if (curso && normalizarValor(valor) !== curso[campo]) {
        setSeleccion((previa) => (previa.has(courseId) ? previa : new Set(previa).add(courseId)));
      }
    },
    [porId],
  );

  const restablecer = useCallback((courseIds: number[], campo?: Campo) => {
    const quitados = new Set(courseIds);
    const sinQuitados = (mapa: ReadonlyMap<number, string>) => new Map([...mapa].filter(([id]) => !quitados.has(id)));
    setPropuestas((previas) => ({
      idnumber: campo === "shortname" ? previas.idnumber : sinQuitados(previas.idnumber),
      shortname: campo === "idnumber" ? previas.shortname : sinQuitados(previas.shortname),
    }));
  }, []);

  const aplicarCopia = (modo: ModoCopia) => {
    const alcanzadas = filasAlcanzadas(cursos, propuestas, seleccion, modo);
    const resultado = copiarNombreCorto(alcanzadas, propuestas);
    setPropuestas((previas) => ({ ...previas, idnumber: resultado.propuestas }));
    setSeleccion((previa) => new Set([...previa, ...resultado.cambiadas]));
  };

  const aplicarTexto = (cambios: Record<Campo, CambioTexto[]>) => {
    const conCambios = (previas: Propuestas, campo: Campo) =>
      new Map([...previas[campo], ...cambios[campo].map((c) => [c.curso.id, c.despues] as const)]);
    const modificados = CAMPOS.flatMap((campo) =>
      cambios[campo].filter((c) => c.despues !== c.curso[campo]).map((c) => c.curso.id),
    );
    setPropuestas((previas) => ({
      idnumber: conCambios(previas, "idnumber"),
      shortname: conCambios(previas, "shortname"),
    }));
    setSeleccion((previa) => new Set([...previa, ...modificados]));
  };

  const comprobar = async (pendientes: ValorPorComprobar[]) => {
    if (!config || pendientes.length === 0) return;
    const total = pendientes.length;
    let previos = 0;
    setProgresoComprobacion({ procesados: 0, total });

    for (const campo of CAMPOS) {
      const valores = pendientes.filter((pendiente) => pendiente.campo === campo).map(({ valor }) => valor);
      const base = previos;
      const resultados = await comprobarValores(config, campo, valores, (procesados) =>
        setProgresoComprobacion({ procesados: base + procesados, total }),
      );
      previos += valores.length;

      setComprobaciones((previas) => {
        const siguientes = new Map(previas);
        resultados.forEach((resultado) =>
          siguientes.set(claveDeComprobacion({ campo, valor: resultado.valor }), resultado),
        );
        return siguientes;
      });
    }
    setProgresoComprobacion(null);
  };

  const previsualizar = () => {
    setFase("previsualizar");
    requestAnimationFrame(() => previsualizacionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    void comprobar(lote.valoresPorComprobar);
  };

  const reintentarComprobacion = () => {
    const valores = valoresDe(lote.filas.filter((f) => f.seleccionada && f.estado === "sin-comprobar"));
    setComprobaciones((previas) => {
      const siguientes = new Map(previas);
      valores.forEach((valor) => siguientes.delete(claveDeComprobacion(valor)));
      return siguientes;
    });
    void comprobar(valores);
  };

  const conNombreCorto = editarCorto || lote.filas.some((fila) => fila.cambiaCampo.shortname);
  const edicionBloqueada = fase !== "edicion";

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:px-8">
      <header className="space-y-2">
        <div className="flex items-center gap-2">
          <Badge variant="secondary">API REST Moodle</Badge>
          {estaConfigurado && (
            <Badge variant="outline" className="border-emerald-300 text-emerald-700 dark:text-emerald-400">
              Token configurado
            </Badge>
          )}
        </div>
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-3xl font-semibold tracking-tight">Número ID de cursos</h1>
          <Button type="button" variant="outline" onClick={() => setAjustesAbiertos(true)}>
            <Settings2 className="mr-1.5 h-4 w-4" />
            Ajustes
          </Button>
        </div>
        <p className="text-muted-foreground">
          Revisa y corrige en lote el Número ID de los cursos de una categoría y, si lo indicas, su nombre corto. No toca
          el nombre completo, la categoría, las matrículas ni los roles.
        </p>
      </header>

      {!estaConfigurado && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-800 dark:border-amber-800/40 dark:bg-amber-950/20 dark:text-amber-300">
          Configura el Token y la URL de Moodle en{" "}
          <button
            type="button"
            onClick={() => setAjustesAbiertos(true)}
            className="rounded font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Ajustes
          </button>{" "}
          para comenzar.
        </div>
      )}

      {/* ── 1. Categoría ── */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FolderTree className="h-4 w-4 text-muted-foreground" /> 1. Categoría
          </CardTitle>
        </CardHeader>
        <CardContent>
          <CategoryPicker
            config={config}
            onConsultar={(categoria, incluir) => void consultar(categoria, incluir)}
            cargando={consultando}
            deshabilitado={!estaConfigurado || edicionBloqueada}
            permitirId
          />
        </CardContent>
      </Card>

      {/* ── 2. Cursos ── */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Hash className="h-4 w-4 text-muted-foreground" /> 2. Cursos y Número ID
            {consulta && (
              <span className="text-sm font-normal text-muted-foreground">
                · {consulta.categoria.nombre}
                {consulta.incluirSubcategorias ? " y subcategorías" : ""}
              </span>
            )}
          </CardTitle>
          {respuesta && cursos.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setTextoAbierto(true)} disabled={edicionBloqueada}>
                <TextCursorInput className="mr-1.5 h-3.5 w-3.5" />
                Añadir o quitar texto
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setCopiaAbierta(true)} disabled={edicionBloqueada}>
                <Copy className="mr-1.5 h-3.5 w-3.5" />
                Copiar nombre corto → Número ID
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {consultando && (
            <div className="flex items-center gap-2 rounded-lg border border-dashed px-4 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Consultando los cursos en Moodle…
            </div>
          )}

          {!consultando && errorConsulta && <Aviso tono="error">{errorConsulta}</Aviso>}

          {!consultando && !errorConsulta && !respuesta && (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-6 py-10 text-center">
              <Hash className="h-6 w-6 text-muted-foreground/60" />
              <p className="text-sm font-medium">Aún no hay cursos</p>
              <p className="text-sm text-muted-foreground">
                Indica una categoría arriba y consulta para ver el nombre corto y el Número ID de cada curso.
              </p>
            </div>
          )}

          {!consultando && respuesta && (
            <>
              {errorRefresco && (
                <Aviso tono="aviso">
                  No se pudo volver a consultar Moodle después de ejecutar, así que la tabla puede no reflejar el
                  estado real. Usa el resultado de la ejecución o consulta de nuevo. Detalle: {errorRefresco}
                </Aviso>
              )}

              {categoriasFallidas.length > 0 && (
                <Aviso tono="aviso">
                  {categoriasFallidas.length} {categoriasFallidas.length === 1 ? "categoría no se pudo" : "categorías no se pudieron"}{" "}
                  consultar; sus cursos no aparecen en la tabla:
                  <ul className="mt-1 space-y-0.5 text-xs">
                    {categoriasFallidas.map((categoria) => (
                      <li key={categoria.id}>
                        <span className="font-medium">{categoria.nombre}</span> ({categoria.id}) — {categoria.error}
                      </li>
                    ))}
                  </ul>
                </Aviso>
              )}

              <CoursesTable
                lote={lote}
                visibles={visibles}
                filtro={filtro}
                onFiltroChange={setFiltro}
                propuestas={propuestas}
                conNombreCorto={conNombreCorto}
                onConNombreCortoChange={setEditarCorto}
                seleccion={seleccion}
                onSeleccionChange={setSeleccion}
                onPropuestaChange={cambiarPropuesta}
                onRestablecer={restablecer}
                soloLectura={edicionBloqueada}
                mostrarCategoria={mostrarCategoria}
              />

              {fase === "edicion" && cursos.length > 0 && (
                <div className="flex flex-wrap items-center gap-3 border-t pt-4">
                  <Button type="button" onClick={previsualizar} disabled={seleccion.size === 0}>
                    <ClipboardList className="mr-1.5 h-4 w-4" />
                    Previsualizar {seleccion.size} seleccionado{seleccion.size !== 1 ? "s" : ""}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    Solo se ejecutan las filas seleccionadas. Antes se comprueba en Moodle que cada valor esté libre.
                  </span>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* ── 3. Previsualización ── */}
      {fase === "previsualizar" && (
        <Card ref={previsualizacionRef}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardList className="h-4 w-4 text-muted-foreground" /> 3. Previsualización
            </CardTitle>
          </CardHeader>
          <CardContent>
            <IdnumberPreview
              lote={lote}
              comprobacion={progresoComprobacion}
              onVolver={() => setFase("edicion")}
              onEjecutar={() => setFase("ejecutar")}
              onReintentarComprobacion={reintentarComprobacion}
            />
          </CardContent>
        </Card>
      )}

      {/* ── 4. Ejecución ── */}
      {fase === "ejecutar" && config && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Play className="h-4 w-4 text-muted-foreground" /> 4. Ejecución
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ExecutionPanel
              config={config}
              lote={lote}
              onCancelar={() => setFase("previsualizar")}
              onFinalizado={() => void refrescar()}
              onVolverALaTabla={() => setFase("edicion")}
            />
          </CardContent>
        </Card>
      )}

      <AddTextPanel
        abierto={textoAbierto}
        onAbiertoChange={setTextoAbierto}
        cursos={cursos}
        mostrados={cursosVisibles}
        hayFiltro={hayFiltro(filtro)}
        propuestas={propuestas}
        seleccion={seleccion}
        onAplicar={aplicarTexto}
      />

      <CopyShortnamePanel
        abierto={copiaAbierta}
        onAbiertoChange={setCopiaAbierta}
        cursos={cursos}
        propuestas={propuestas}
        seleccion={seleccion}
        onAplicar={aplicarCopia}
      />

      <SettingsSidebar
        open={ajustesAbiertos}
        onClose={() => {
          setAjustesAbiertos(false);
          void recargar();
        }}
      />
    </main>
  );
}
