"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, BookOpen, Download, ExternalLink, Search } from "lucide-react";

import { CeldaMatriculas } from "@/components/cursos-categoria/celda-matriculas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { descargarCursos, urlDelCurso } from "@/lib/cursos-categoria/csv";
import { filtrarCursos, ordenarCursos, type ColumnaOrdenable, type Orden } from "@/lib/cursos-categoria/orden";
import { SIN_CONTAR, type EstadoConteo } from "@/lib/cursos-categoria/types";
import { formatearFecha } from "@/lib/moodle/fechas";
import type { CursoDeCategoria } from "@/lib/moodle/types";
import { cn } from "@/lib/utils";

interface CursosTableProps {
  cursos: readonly CursoDeCategoria[];
  conteos: ReadonlyMap<number, EstadoConteo>;
  moodleUrl: string;
  nombreCategoria: string;
  mostrarCategoria: boolean;
  conteoCompleto: boolean;
}

const ORDEN_INICIAL: Orden = { columna: "fullname", direccion: "asc" };

export function CursosTable({
  cursos,
  conteos,
  moodleUrl,
  nombreCategoria,
  mostrarCategoria,
  conteoCompleto,
}: CursosTableProps) {
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<Orden>(ORDEN_INICIAL);

  const visibles = useMemo(
    () => ordenarCursos(filtrarCursos(cursos, busqueda), orden, conteos),
    [cursos, busqueda, orden, conteos],
  );

  const ordenarPor = (columna: ColumnaOrdenable) =>
    setOrden((actual) =>
      actual.columna === columna
        ? { columna, direccion: actual.direccion === "asc" ? "desc" : "asc" }
        : { columna, direccion: "asc" },
    );

  const descargar = () =>
    descargarCursos({ cursos: visibles, conteos, moodleUrl, nombreCategoria, incluirCategoria: mostrarCategoria });

  const encabezado = (columna: ColumnaOrdenable, etiqueta: string, alineacion?: "inicio" | "numero" | "fin") => (
    <EncabezadoOrdenable columna={columna} orden={orden} onOrdenar={ordenarPor} alineacion={alineacion}>
      {etiqueta}
    </EncabezadoOrdenable>
  );

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
        <div className="space-y-1">
          <Label htmlFor="buscar-curso-categoria" className="text-xs text-muted-foreground">
            Buscar por nombre completo, nombre corto o Número ID
          </Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="buscar-curso-categoria"
              type="search"
              value={busqueda}
              onChange={(event) => setBusqueda(event.target.value)}
              placeholder="Ej. MAT-101 o Cálculo diferencial"
              className="pl-8"
            />
          </div>
        </div>

        <Button type="button" variant="outline" onClick={descargar} disabled={visibles.length === 0}>
          <Download className="mr-1.5 h-4 w-4" />
          Descargar CSV{conteoCompleto ? "" : " (conteo parcial)"}
        </Button>
      </div>

      <p className="text-xs text-muted-foreground" aria-live="polite">
        Mostrando <span className="font-semibold tabular-nums text-foreground">{visibles.length}</span> de{" "}
        {cursos.length} cursos{busqueda.trim() && " · el CSV exporta los cursos que se muestran"}
      </p>

      {visibles.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-6 py-10 text-center">
          <BookOpen className="h-6 w-6 text-muted-foreground/60" />
          <p className="text-sm font-medium">
            {cursos.length === 0 ? "Esta categoría no tiene cursos" : "Ningún curso coincide con la búsqueda"}
          </p>
          <p className="text-sm text-muted-foreground">
            {cursos.length === 0
              ? "Prueba a incluir subcategorías o verifica que el token pueda ver los cursos ocultos."
              : "Busca por otra parte del nombre, el nombre corto o el Número ID."}
          </p>
        </div>
      ) : (
        // Un solo contenedor con scroll en los dos ejes, el del primitivo Table:
        // anidar otro deja el encabezado sticky sin efecto y la barra
        // horizontal al final de todas las filas.
        <div className="overflow-hidden rounded-lg border [&_[data-slot=table-container]]:max-h-[36rem] [&_[data-slot=table-container]]:overflow-auto">
          <Table className="min-w-[64rem]">
            <TableHeader className="sticky top-0 z-10 bg-muted">
              <TableRow>
                {encabezado("fullname", "Nombre completo", "inicio")}
                {encabezado("idnumber", "Número ID del curso")}
                {encabezado("shortname", "Nombre corto del curso")}
                {encabezado("startdate", "Fecha de inicio")}
                {encabezado("enddate", "Fecha de finalización")}
                {encabezado("matriculas", "Matriculados (incluye suspendidos)", "numero")}
                {mostrarCategoria && encabezado("categoria", "Categoría", "fin")}
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibles.map((curso) => (
                <TableRow key={curso.id}>
                  <TableCell className="whitespace-normal pl-4 align-top">{curso.fullname}</TableCell>
                  <TableCell className="align-top">
                    {curso.idnumber ? (
                      <span className="font-mono text-xs">{curso.idnumber}</span>
                    ) : (
                      <SinDato>Sin Número ID</SinDato>
                    )}
                  </TableCell>
                  <TableCell className="align-top">
                    <a
                      href={urlDelCurso(moodleUrl, curso.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {curso.shortname}
                      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
                      <span className="sr-only">(abre el curso en Moodle en una pestaña nueva)</span>
                    </a>
                  </TableCell>
                  <CeldaFecha marca={curso.startdate} />
                  <CeldaFecha marca={curso.enddate} />
                  <TableCell className="pr-4 text-right align-top">
                    <CeldaMatriculas conteo={conteos.get(curso.id) ?? SIN_CONTAR} />
                  </TableCell>
                  {mostrarCategoria && (
                    <TableCell className="whitespace-normal pr-4 align-top text-muted-foreground">
                      {curso.categoryName}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function CeldaFecha({ marca }: { marca: number }) {
  const fecha = formatearFecha(marca);
  return (
    <TableCell className="align-top tabular-nums">{fecha ?? <SinDato>Sin fecha</SinDato>}</TableCell>
  );
}

function SinDato({ children }: { children: ReactNode }) {
  return <span className="text-xs text-muted-foreground/70">{children}</span>;
}

interface EncabezadoOrdenableProps {
  columna: ColumnaOrdenable;
  orden: Orden;
  onOrdenar: (columna: ColumnaOrdenable) => void;
  /** inicio y fin: primera y última columna; numero: alineada a la derecha. */
  alineacion?: "inicio" | "numero" | "fin";
  children: ReactNode;
}

function EncabezadoOrdenable({ columna, orden, onOrdenar, alineacion, children }: EncabezadoOrdenableProps) {
  const activa = orden.columna === columna;
  const ascendente = orden.direccion === "asc";
  const Icono = !activa ? ArrowUpDown : ascendente ? ArrowUp : ArrowDown;

  return (
    <TableHead
      aria-sort={activa ? (ascendente ? "ascending" : "descending") : "none"}
      className={cn(alineacion === "inicio" && "pl-4", alineacion === "fin" && "pr-4", alineacion === "numero" && "pr-4 text-right")}
    >
      <button
        type="button"
        onClick={() => onOrdenar(columna)}
        className={cn(
          "inline-flex items-center gap-1 rounded py-1 font-medium transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          alineacion === "numero" && "flex-row-reverse",
          activa ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {children}
        <Icono className={cn("h-3.5 w-3.5 shrink-0", !activa && "opacity-40")} aria-hidden />
      </button>
    </TableHead>
  );
}
