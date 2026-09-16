"use client";

import { useCallback, useMemo, useState } from "react";
import { FolderTree, Loader2, RotateCcw, Settings2, TableProperties, Users } from "lucide-react";

import { Aviso } from "@/components/aviso";
import { formatearNumero } from "@/components/cursos-categoria/celda-matriculas";
import { CursosTable } from "@/components/cursos-categoria/cursos-table";
import { CategoryPicker, type CategoriaElegida } from "@/components/moodle/category-picker";
import { SettingsSidebar } from "@/components/settings-sidebar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useConteoMatriculas } from "@/hooks/use-conteo-matriculas";
import { useMoodleConfig } from "@/hooks/use-moodle-config";
import { MAX_CURSOS_CONTEO_AUTOMATICO, resumirConteos } from "@/lib/cursos-categoria/types";
import { consultarCursosDeCategoria } from "@/lib/moodle/cursos-de-categoria-api";
import type { CursosDeCategoriaResponse } from "@/lib/moodle/types";

interface Consulta {
  categoria: CategoriaElegida;
  incluirSubcategorias: boolean;
}

const plural = (cantidad: number, singular: string, varios: string) => (cantidad === 1 ? singular : varios);

export default function CursosPorCategoriaPage() {
  const { config, estaConfigurado, recargar } = useMoodleConfig();
  const [ajustesAbiertos, setAjustesAbiertos] = useState(false);

  const [consulta, setConsulta] = useState<Consulta | null>(null);
  const [respuesta, setRespuesta] = useState<CursosDeCategoriaResponse | null>(null);
  const [consultando, setConsultando] = useState(false);
  const [errorConsulta, setErrorConsulta] = useState<string | null>(null);

  const { conteos, contar, reiniciar } = useConteoMatriculas(config);

  const cursos = useMemo(() => respuesta?.cursos ?? [], [respuesta]);
  const courseIds = useMemo(() => cursos.map((curso) => curso.id), [cursos]);
  const resumen = useMemo(() => resumirConteos(courseIds, conteos), [courseIds, conteos]);

  const categoriasFallidas = respuesta?.categorias.filter((categoria) => !categoria.ok) ?? [];
  const idsSinContar = courseIds.filter((id) => (conteos.get(id)?.estado ?? "sin-contar") === "sin-contar");
  const fallidos = cursos.flatMap((curso) => {
    const conteo = conteos.get(curso.id);
    return conteo?.estado === "error" ? [{ curso, mensaje: conteo.mensaje }] : [];
  });
  const contando = resumen.pendientes > 0;
  const conteoCompleto = resumen.pendientes + resumen.fallidos + resumen.sinContar === 0;

  // El conteo solo se lanza desde aquí o desde un botón: buscar y ordenar la
  // tabla no lo relanzan.
  const consultar = useCallback(
    async (categoria: CategoriaElegida, incluirSubcategorias: boolean) => {
      if (!config) return;
      reiniciar();
      setConsultando(true);
      setErrorConsulta(null);

      try {
        const nueva = await consultarCursosDeCategoria(config, categoria.id, incluirSubcategorias);
        setRespuesta(nueva);
        setConsulta({ categoria, incluirSubcategorias });
        if (nueva.cursos.length <= MAX_CURSOS_CONTEO_AUTOMATICO) {
          void contar(nueva.cursos.map((curso) => curso.id));
        }
      } catch (err) {
        setRespuesta(null);
        setConsulta(null);
        setErrorConsulta(err instanceof Error ? err.message : "Error inesperado al consultar los cursos");
      } finally {
        setConsultando(false);
      }
    },
    [config, contar, reiniciar],
  );

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:px-8">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">API REST Moodle</Badge>
          <Badge variant="outline">Solo lectura</Badge>
          {estaConfigurado && (
            <Badge variant="outline" className="border-emerald-300 text-emerald-700 dark:text-emerald-400">
              Token configurado
            </Badge>
          )}
        </div>
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-3xl font-semibold tracking-tight">Cursos por categoría</h1>
          <Button type="button" variant="outline" onClick={() => setAjustesAbiertos(true)}>
            <Settings2 className="mr-1.5 h-4 w-4" />
            Ajustes
          </Button>
        </div>
        <p className="text-muted-foreground">
          Consulta los cursos de una categoría con sus fechas y el número de matriculados. Este reporte solo lee
          Moodle: no modifica cursos, matrículas ni roles.
        </p>
      </header>

      {!estaConfigurado && (
        <Aviso tono="aviso">
          Configura el Token y la URL de Moodle en{" "}
          <button
            type="button"
            onClick={() => setAjustesAbiertos(true)}
            className="rounded font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Ajustes
          </button>{" "}
          para comenzar.
        </Aviso>
      )}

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
            deshabilitado={!estaConfigurado}
          />
        </CardContent>
      </Card>

      <Card className="min-w-0">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-base">
            <TableProperties className="h-4 w-4 text-muted-foreground" /> 2. Cursos
            {consulta && (
              <span className="text-sm font-normal text-muted-foreground">
                · {consulta.categoria.nombre}
                {consulta.incluirSubcategorias ? " y subcategorías" : ""}
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="min-w-0 space-y-4">
          {consultando && (
            <div className="flex items-center gap-2 rounded-lg border border-dashed px-4 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Consultando los cursos en Moodle…
            </div>
          )}

          {!consultando && errorConsulta && <Aviso tono="error">{errorConsulta}</Aviso>}

          {!consultando && !errorConsulta && !respuesta && (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-6 py-10 text-center">
              <TableProperties className="h-6 w-6 text-muted-foreground/60" />
              <p className="text-sm font-medium">Aún no hay cursos</p>
              <p className="text-sm text-muted-foreground">
                Elige una categoría arriba y consulta para ver sus cursos, fechas y matriculados.
              </p>
            </div>
          )}

          {!consultando && respuesta && consulta && config && (
            <>
              {categoriasFallidas.length > 0 && (
                <Aviso tono="aviso">
                  {categoriasFallidas.length}{" "}
                  {plural(categoriasFallidas.length, "categoría no se pudo", "categorías no se pudieron")} consultar;
                  sus cursos no aparecen en la tabla:
                  <ul className="mt-1 space-y-0.5 text-xs">
                    {categoriasFallidas.map((categoria) => (
                      <li key={categoria.id}>
                        <span className="font-medium">{categoria.nombre}</span> ({categoria.id}) — {categoria.error}
                      </li>
                    ))}
                  </ul>
                </Aviso>
              )}

              <ResumenCursos
                totalCursos={cursos.length}
                totalMatriculas={resumen.totalMatriculas}
                conteoCompleto={conteoCompleto}
                pendientes={resumen.pendientes}
                fallidos={resumen.fallidos}
                sinContar={resumen.sinContar}
              />

              {!contando && idsSinContar.length > 0 && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed px-4 py-3">
                  <Button type="button" onClick={() => void contar(idsSinContar)}>
                    <Users className="mr-1.5 h-4 w-4" />
                    Contar matriculados ({formatearNumero(idsSinContar.length)}{" "}
                    {plural(idsSinContar.length, "consulta", "consultas")})
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    Con más de {MAX_CURSOS_CONTEO_AUTOMATICO} cursos el conteo no arranca solo: hace una consulta a
                    Moodle por curso.
                  </span>
                </div>
              )}

              {!contando && fallidos.length > 0 && (
                <Aviso tono="aviso">
                  <p>
                    No se pudo contar en {fallidos.length} {plural(fallidos.length, "curso", "cursos")}; su celda
                    muestra un guion. El total de matrículas no los incluye.
                  </p>
                  <details className="mt-1 text-xs">
                    <summary className="cursor-pointer font-medium">Ver motivos</summary>
                    <ul className="mt-1 space-y-0.5">
                      {fallidos.map(({ curso, mensaje }) => (
                        <li key={curso.id}>
                          <span className="font-medium">{curso.shortname}</span> ({curso.id}) — {mensaje}
                        </li>
                      ))}
                    </ul>
                  </details>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() => void contar(fallidos.map(({ curso }) => curso.id))}
                  >
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                    Reintentar {fallidos.length === 1 ? "el fallido" : `los ${fallidos.length} fallidos`}
                  </Button>
                </Aviso>
              )}

              <CursosTable
                cursos={cursos}
                conteos={conteos}
                moodleUrl={config.moodleUrl}
                nombreCategoria={consulta.categoria.nombre}
                mostrarCategoria={consulta.incluirSubcategorias}
                conteoCompleto={conteoCompleto}
              />
            </>
          )}
        </CardContent>
      </Card>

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

interface ResumenCursosProps {
  totalCursos: number;
  totalMatriculas: number;
  conteoCompleto: boolean;
  pendientes: number;
  fallidos: number;
  sinContar: number;
}

function ResumenCursos({ totalCursos, totalMatriculas, conteoCompleto, pendientes, fallidos, sinContar }: ResumenCursosProps) {
  const faltantes = [
    pendientes > 0 && `${formatearNumero(pendientes)} ${plural(pendientes, "pendiente", "pendientes")}`,
    fallidos > 0 && `${formatearNumero(fallidos)} ${plural(fallidos, "fallido", "fallidos")}`,
    sinContar > 0 && `${formatearNumero(sinContar)} sin contar`,
  ].filter(Boolean);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
        <dl className="flex flex-wrap items-end gap-x-8 gap-y-3">
          <div>
            <dt className="text-xs text-muted-foreground">Cursos</dt>
            <dd className="text-2xl font-semibold tabular-nums">{formatearNumero(totalCursos)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Matrículas</dt>
            <dd className="flex flex-wrap items-baseline gap-2">
              <span className="text-2xl font-semibold tabular-nums">{formatearNumero(totalMatriculas)}</span>
              {!conteoCompleto && (
                <span className="rounded-full border border-amber-300 px-2 py-0.5 text-xs text-amber-800 dark:border-amber-800/60 dark:text-amber-300">
                  Parcial: {faltantes.join(", ")}
                </span>
              )}
            </dd>
          </div>
        </dl>
        {pendientes > 0 && (
          <p className="flex items-center gap-1.5 pb-1 text-xs text-muted-foreground" aria-live="polite">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            Contando matriculados…
          </p>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Matriculados cuenta todas las matrículas de cada curso, incluidas las suspendidas y las que están fuera de sus
        fechas, como la página Participantes de Moodle sin filtros. El total suma matrículas, no personas: alguien
        inscrito en tres cursos cuenta tres veces.
      </p>
    </div>
  );
}
