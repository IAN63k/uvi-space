"use client";

import { useRef, type KeyboardEvent } from "react";
import { AlertTriangle, ArrowDownToLine, BookOpen, Search, TriangleAlert, Undo2 } from "lucide-react";

import { CampoPropuesta } from "@/components/numero-id/campo-propuesta";
import { APARIENCIA_ESTADO, EstadoBadge, esFilaEnConflicto } from "@/components/numero-id/estado-badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { CampoBusqueda, FiltroCursos } from "@/lib/numero-id/filtro";
import type { EstadoFila, FilaEvaluada, Lote, Propuestas } from "@/lib/numero-id/plan";
import { CAMPOS, NOMBRE_CAMPO, type Campo } from "@/lib/numero-id/types";
import type { AvisoValor } from "@/lib/numero-id/valor";
import { cn } from "@/lib/utils";

const CAMPOS_BUSQUEDA: { valor: CampoBusqueda; etiqueta: string; ejemplo: string }[] = [
  { valor: "todo", etiqueta: "Todo", ejemplo: "Ej. MAT-101 o Cálculo diferencial" },
  { valor: "nombre", etiqueta: "Nombre completo", ejemplo: "Ej. Cálculo diferencial" },
  { valor: "nombre-corto", etiqueta: "Nombre corto", ejemplo: "Ej. Conv_202601" },
  { valor: "numero-id", etiqueta: "Número ID", ejemplo: "Ej. A1-002" },
];

const ORDEN_ESTADOS: EstadoFila[] = [
  "listo",
  "vacio",
  "sin-cambios",
  "duplicado",
  "circular",
  "ocupado",
  "sin-comprobar",
  "demasiado-largo",
  "sin-nombre-corto",
];

const TEXTO_AVISO: Record<AvisoValor, string> = {
  "espacios-internos": "Tiene espacios internos",
  "caracteres-inusuales": "Tiene caracteres poco habituales",
};

interface CoursesTableProps {
  lote: Lote;
  /** Filas que pasan el filtro; las calcula la página, que también las usa. */
  visibles: FilaEvaluada[];
  filtro: FiltroCursos;
  onFiltroChange: (filtro: FiltroCursos) => void;
  /** Texto tal como se escribió en cada campo; sin entrada, el valor actual. */
  propuestas: Propuestas;
  /** Muestra la columna para editar el nombre corto. */
  conNombreCorto: boolean;
  onConNombreCortoChange: (visible: boolean) => void;
  seleccion: ReadonlySet<number>;
  onSeleccionChange: (seleccion: Set<number>) => void;
  onPropuestaChange: (campo: Campo, courseId: number, valor: string) => void;
  /** Sin campo, restablece los dos. */
  onRestablecer: (courseIds: number[], campo?: Campo) => void;
  soloLectura: boolean;
  mostrarCategoria: boolean;
}

export function CoursesTable({
  lote,
  visibles,
  filtro,
  onFiltroChange,
  propuestas,
  conNombreCorto,
  onConNombreCortoChange,
  seleccion,
  onSeleccionChange,
  onPropuestaChange,
  onRestablecer,
  soloLectura,
  mostrarCategoria,
}: CoursesTableProps) {
  const contenedorRef = useRef<HTMLDivElement>(null);
  const ultimoConflictoRef = useRef<string | null>(null);

  const conflictos = lote.filas.filter(esFilaEnConflicto).length;

  const elegirEstado = (estado: FiltroCursos["estado"]) => onFiltroChange({ ...filtro, estado });
  const ejemplo = CAMPOS_BUSQUEDA.find(({ valor }) => valor === filtro.campo)?.ejemplo;

  const idsVisibles = visibles.map((fila) => fila.curso.id);
  const seleccionadasVisibles = idsVisibles.filter((id) => seleccion.has(id)).length;
  const todasSeleccionadas = idsVisibles.length > 0 && seleccionadasVisibles === idsVisibles.length;

  const alternarSeleccion = (ids: number[], marcar: boolean) => {
    const siguiente = new Set(seleccion);
    ids.forEach((id) => (marcar ? siguiente.add(id) : siguiente.delete(id)));
    onSeleccionChange(siguiente);
  };

  const campos = (campo?: Campo) => [
    ...(contenedorRef.current?.querySelectorAll<HTMLInputElement>(
      campo ? `input[data-propuesta="${campo}"]` : "input[data-propuesta]",
    ) ?? []),
  ];

  const enfocarCampo = (campo: HTMLInputElement | undefined) => {
    if (!campo) return;
    campo.focus();
    campo.select();
    campo.scrollIntoView({ block: "nearest" });
  };

  // Al pulsar el botón el foco sale del campo: se recuerda el último conflicto
  // visitado para que cada pulsación avance al siguiente.
  const irAlSiguienteConflicto = () => {
    const lista = campos();
    const desde = lista.findLastIndex((campo) => campo.dataset.courseId === ultimoConflictoRef.current);
    const enConflicto = (campo: HTMLInputElement) => campo.dataset.conflicto === "true";
    const siguiente = lista.slice(desde + 1).find(enConflicto) ?? lista.find(enConflicto);
    ultimoConflictoRef.current = siguiente?.dataset.courseId ?? null;
    enfocarCampo(siguiente);
  };

  const alPulsarTecla = (event: KeyboardEvent<HTMLInputElement>, campo: Campo, courseId: number) => {
    const entrada = event.currentTarget;
    const lista = campos(campo);
    const indice = lista.indexOf(entrada);

    if (event.key === "ArrowDown" || event.key === "Enter") {
      event.preventDefault();
      enfocarCampo(lista[indice + 1]);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      enfocarCampo(lista[indice - 1]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      onPropuestaChange(campo, courseId, entrada.dataset.alEnfocar ?? entrada.value);
    }
  };

  const conEdicion = [...seleccion].filter((id) => CAMPOS.some((campo) => propuestas[campo].has(id)));
  const hayCambioDeCorto = lote.filas.some((fila) => fila.cambiaCampo.shortname);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-[auto_minmax(0,1fr)_auto] md:items-end">
        <div className="space-y-1">
          <Label htmlFor="buscar-en" className="text-xs text-muted-foreground">
            Buscar en
          </Label>
          <select
            id="buscar-en"
            value={filtro.campo}
            onChange={(event) => onFiltroChange({ ...filtro, campo: event.target.value as CampoBusqueda })}
            className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {CAMPOS_BUSQUEDA.map(({ valor, etiqueta }) => (
              <option key={valor} value={valor}>
                {etiqueta}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <Label htmlFor="buscar-curso" className="text-xs text-muted-foreground">
            {filtro.campo === "todo"
              ? "Nombre, nombre corto, Número ID o ID de curso"
              : filtro.campo === "numero-id"
                ? "Número ID actual o propuesto"
                : "Texto que debe contener"}
          </Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="buscar-curso"
              type="search"
              value={filtro.texto}
              onChange={(event) => onFiltroChange({ ...filtro, texto: event.target.value })}
              placeholder={ejemplo}
              className="pl-8"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={irAlSiguienteConflicto}
            disabled={!visibles.some(esFilaEnConflicto)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-destructive/40 px-2.5 text-sm font-medium text-destructive transition-colors hover:bg-destructive/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40"
          >
            <ArrowDownToLine className="h-3.5 w-3.5" />
            Siguiente conflicto
          </button>
          {!soloLectura && conEdicion.length > 0 && (
            <button
              type="button"
              onClick={() => onRestablecer(conEdicion)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Restablecer {conEdicion.length} seleccionada{conEdicion.length !== 1 ? "s" : ""}
            </button>
          )}
        </div>
      </div>

      <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap gap-1.5">
        <ChipFiltro activo={filtro.estado === "todos"} onClick={() => elegirEstado("todos")} etiqueta="Todos" valor={lote.filas.length} />
        {conflictos > 0 && (
          <ChipFiltro
            activo={filtro.estado === "conflictos"}
            onClick={() => elegirEstado("conflictos")}
            etiqueta="En conflicto"
            valor={conflictos}
            franja="bg-destructive"
          />
        )}
        {ORDEN_ESTADOS.filter((estado) => lote.conteoPorEstado[estado] > 0 || estado === "vacio").map((estado) => (
          <ChipFiltro
            key={estado}
            activo={filtro.estado === estado}
            onClick={() => elegirEstado(estado)}
            etiqueta={APARIENCIA_ESTADO[estado].etiqueta}
            valor={lote.conteoPorEstado[estado]}
            franja={APARIENCIA_ESTADO[estado].franja}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="text-xs text-muted-foreground" aria-live="polite">
          Mostrando <span className="font-semibold tabular-nums text-foreground">{visibles.length}</span> de{" "}
          {lote.filas.length} cursos ·{" "}
          <span className="font-semibold tabular-nums text-foreground">{seleccion.size}</span> seleccionado
          {seleccion.size !== 1 ? "s" : ""} para ejecutar
        </p>
        {/* Con cambios pendientes no se puede ocultar: se ejecutarían sin verse. */}
        <div className="flex items-center gap-2">
          <Checkbox
            id="editar-nombre-corto"
            checked={conNombreCorto}
            onCheckedChange={(valor) => onConNombreCortoChange(valor === true)}
            disabled={soloLectura || hayCambioDeCorto}
          />
          <Label htmlFor="editar-nombre-corto" className="text-xs font-normal">
            Editar el nombre corto
          </Label>
        </div>
      </div>

      {visibles.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-6 py-10 text-center">
          <BookOpen className="h-6 w-6 text-muted-foreground/60" />
          <p className="text-sm font-medium">
            {lote.filas.length === 0 ? "La categoría no tiene cursos" : "Ningún curso coincide con el filtro"}
          </p>
          <p className="text-sm text-muted-foreground">
            {lote.filas.length === 0
              ? "Prueba a incluir subcategorías o verifica que el token pueda ver los cursos ocultos."
              : "Ajusta la búsqueda o elige otro estado."}
          </p>
        </div>
      ) : (
        <div ref={contenedorRef}>
          <Table containerClassName="max-h-[36rem] rounded-lg border" className={conNombreCorto ? "min-w-[76rem]" : "min-w-[60rem]"}>
            <TableHeader className="sticky top-0 z-10 bg-muted">
              <TableRow>
                <TableHead className="w-10 pl-4">
                  <Checkbox
                    checked={todasSeleccionadas}
                    indeterminate={seleccionadasVisibles > 0 && !todasSeleccionadas}
                    onCheckedChange={(marcado) => alternarSeleccion(idsVisibles, marcado === true)}
                    disabled={soloLectura}
                    aria-label="Seleccionar todos los cursos visibles"
                  />
                </TableHead>
                <TableHead className="w-20">ID</TableHead>
                <TableHead>Nombre completo</TableHead>
                <TableHead>Nombre corto</TableHead>
                <TableHead>Número ID actual</TableHead>
                <TableHead className="w-64">Número ID propuesto</TableHead>
                {conNombreCorto && <TableHead className="w-72">Nombre corto propuesto</TableHead>}
                <TableHead className="w-52">Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibles.map((fila) => (
                <FilaCurso
                  key={fila.curso.id}
                  fila={fila}
                  lote={lote}
                  propuestas={propuestas}
                  conNombreCorto={conNombreCorto}
                  seleccionada={seleccion.has(fila.curso.id)}
                  soloLectura={soloLectura}
                  mostrarCategoria={mostrarCategoria}
                  onSeleccionar={(marcar) => alternarSeleccion([fila.curso.id], marcar)}
                  onCambiar={(campo, valor) => onPropuestaChange(campo, fila.curso.id, valor)}
                  onRestablecer={(campo) => onRestablecer([fila.curso.id], campo)}
                  onTecla={(event, campo) => alPulsarTecla(event, campo, fila.curso.id)}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {!soloLectura && (
        <p className="text-[11px] text-muted-foreground/80">
          En los campos propuestos: ↑ ↓ o Enter cambian de fila · Esc deshace lo escrito desde que entraste al campo.
        </p>
      )}
    </div>
  );
}

function ChipFiltro({
  activo,
  onClick,
  etiqueta,
  valor,
  franja,
}: {
  activo: boolean;
  onClick: () => void;
  etiqueta: string;
  valor: number;
  franja?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={onClick}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        activo ? "border-foreground bg-foreground text-background" : "hover:bg-muted",
      )}
    >
      {franja && <span className={cn("h-3 w-1 rounded-full", franja)} aria-hidden />}
      {etiqueta}
      <span className="font-semibold tabular-nums">{valor}</span>
    </button>
  );
}

interface FilaCursoProps {
  fila: FilaEvaluada;
  lote: Lote;
  propuestas: Propuestas;
  conNombreCorto: boolean;
  seleccionada: boolean;
  soloLectura: boolean;
  mostrarCategoria: boolean;
  onSeleccionar: (marcar: boolean) => void;
  onCambiar: (campo: Campo, valor: string) => void;
  onRestablecer: (campo: Campo) => void;
  onTecla: (event: KeyboardEvent<HTMLInputElement>, campo: Campo) => void;
}

function FilaCurso({
  fila,
  lote,
  propuestas,
  conNombreCorto,
  seleccionada,
  soloLectura,
  mostrarCategoria,
  onSeleccionar,
  onCambiar,
  onRestablecer,
  onTecla,
}: FilaCursoProps) {
  const { curso } = fila;
  const enConflicto = esFilaEnConflicto(fila);
  const nombre = `${curso.shortname} (${curso.id})`;

  const campo = (cual: Campo) => ({
    campo: cual,
    courseId: curso.id,
    nombre,
    texto: propuestas[cual].get(curso.id) ?? curso[cual],
    cambia: fila.cambiaCampo[cual],
    editada: propuestas[cual].has(curso.id) && fila.cambiaCampo[cual],
    enConflicto: enConflicto && fila.campoEnConflicto === cual,
    soloLectura,
    onCambiar: (valor: string) => onCambiar(cual, valor),
    onRestablecer: () => onRestablecer(cual),
    onTecla: (event: KeyboardEvent<HTMLInputElement>) => onTecla(event, cual),
  });

  return (
    <TableRow
      data-state={seleccionada ? "selected" : undefined}
      className={cn(enConflicto && "bg-destructive/[0.04] hover:bg-destructive/[0.07]")}
    >
      <TableCell className="relative pl-4 align-top">
        <span className={cn("absolute inset-y-0 left-0 w-1", APARIENCIA_ESTADO[fila.estado].franja)} aria-hidden />
        <Checkbox
          checked={seleccionada}
          onCheckedChange={(valor) => onSeleccionar(valor === true)}
          disabled={soloLectura}
          aria-label={`Seleccionar ${nombre} para ejecutar`}
          className="mt-1.5"
        />
      </TableCell>
      <TableCell className="align-top pt-3 font-mono text-xs text-muted-foreground">{curso.id}</TableCell>
      <TableCell className="max-w-[18rem] align-top pt-2.5">
        <span className="block whitespace-normal text-sm leading-snug">{curso.fullname}</span>
        {mostrarCategoria && (
          <span className="block truncate text-[11px] text-muted-foreground">{curso.categoryName}</span>
        )}
      </TableCell>
      <TableCell className="align-top pt-2.5 font-mono text-xs">{curso.shortname}</TableCell>
      <TableCell className="align-top pt-2.5">
        {curso.idnumber === "" ? (
          <span className="text-xs text-muted-foreground/60">— vacío —</span>
        ) : (
          <span className="font-mono text-xs">{curso.idnumber}</span>
        )}
        {fila.posibleDuenoExterno && (
          <span className="mt-0.5 flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400">
            <TriangleAlert className="h-3 w-3 shrink-0" aria-hidden />
            No coincide con el nombre corto
          </span>
        )}
      </TableCell>
      <TableCell className="align-top">
        <CampoPropuesta {...campo("idnumber")} />
        {fila.avisos.map((aviso) => (
          <span key={aviso} className="mt-0.5 flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden />
            {TEXTO_AVISO[aviso]}
          </span>
        ))}
      </TableCell>
      {conNombreCorto && (
        <TableCell className="align-top">
          <CampoPropuesta {...campo("shortname")} />
        </TableCell>
      )}
      <TableCell className="align-top pt-2">
        <EstadoBadge fila={fila} />
        <DetalleEstado fila={fila} lote={lote} />
      </TableCell>
    </TableRow>
  );
}

const referencia = (lote: Lote, courseId: number) => {
  const curso = lote.porId.get(courseId)?.curso;
  return curso ? `${curso.id} · ${curso.shortname}` : String(courseId);
};

function DetalleEstado({ fila, lote }: { fila: FilaEvaluada; lote: Lote }) {
  const clase = "mt-1 block whitespace-normal text-[11px] leading-snug";

  if (fila.estado === "duplicado") {
    return (
      <span className={cn(clase, "text-destructive")}>
        Mismo {NOMBRE_CAMPO[fila.campoEnConflicto]} que {fila.conflictoCon.map((id) => referencia(lote, id)).join(", ")}
      </span>
    );
  }
  if (fila.estado === "circular") {
    return (
      <span className={cn(clase, "text-destructive")}>
        Su {NOMBRE_CAMPO[fila.campoEnConflicto]} lo tiene {fila.conflictoCon.map((id) => referencia(lote, id)).join(", ")}, que a su vez espera este
      </span>
    );
  }
  if (fila.estado === "ocupado") {
    return (
      <span className={cn(clase, "text-destructive")}>
        Ese {NOMBRE_CAMPO[fila.campoEnConflicto]} lo tiene {fila.ocupantes.map((o) => `${o.id} · ${o.shortname}`).join(", ")}
      </span>
    );
  }
  if (fila.estado === "sin-comprobar") {
    return <span className={cn(clase, "text-amber-700 dark:text-amber-400")}>{fila.errorComprobacion}</span>;
  }
  if (fila.estado === "demasiado-largo") {
    return <span className={cn(clase, "text-destructive")}>{NOMBRE_CAMPO[fila.campoEnConflicto]}: {[...fila.propuesto[fila.campoEnConflicto]].length} caracteres</span>;
  }
  if (fila.cambia && !fila.seleccionada) {
    return <span className={cn(clase, "text-muted-foreground")}>No seleccionado: no se ejecutará</span>;
  }
  return null;
}
