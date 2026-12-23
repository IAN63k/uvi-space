"use client";

import { useMemo, useState } from "react";
import { ArrowRight, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { CursoDeCategoria } from "@/lib/moodle/types";
import { planificarTexto, type CambioTexto, type PosicionTexto } from "@/lib/numero-id/anadir-texto";
import { guardarUltimoTexto, leerUltimoTexto } from "@/lib/numero-id/ultimo-texto";
import { LONGITUD_MAXIMA_IDNUMBER } from "@/lib/numero-id/valor";
import { cn } from "@/lib/utils";

const MAX_EJEMPLOS = 5;

type Alcance = "todos" | "mostrados" | "seleccionados";

interface AddTextPanelProps {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  cursos: CursoDeCategoria[];
  /** Cursos que pasan el filtro de la tabla. */
  mostrados: CursoDeCategoria[];
  hayFiltro: boolean;
  propuestas: ReadonlyMap<number, string>;
  seleccion: ReadonlySet<number>;
  onAplicar: (cambios: CambioTexto[]) => void;
}

const cuantos = (n: number) => `${n} curso${n !== 1 ? "s" : ""}`;

export function AddTextPanel({
  abierto,
  onAbiertoChange,
  cursos,
  mostrados,
  hayFiltro,
  propuestas,
  seleccion,
  onAplicar,
}: AddTextPanelProps) {
  // El panel cerrado no pinta estos valores, así que leerlos al montar no
  // produce diferencias con el HTML del servidor.
  const [inicial] = useState(leerUltimoTexto);
  const [quitar, setQuitar] = useState(inicial.quitar);
  const [texto, setTexto] = useState(inicial.texto);
  const [posicion, setPosicion] = useState<PosicionTexto>(inicial.posicion);
  const [alcanceElegido, setAlcanceElegido] = useState<Alcance | null>(null);

  // Con un filtro puesto, lo esperable es actuar sobre lo que se está viendo.
  const alcance = alcanceElegido ?? (hayFiltro ? "mostrados" : "todos");

  const porAlcance = useMemo<Record<Alcance, CursoDeCategoria[]>>(
    () => ({
      todos: cursos,
      mostrados,
      seleccionados: cursos.filter((curso) => seleccion.has(curso.id)),
    }),
    [cursos, mostrados, seleccion],
  );

  const plan = useMemo(
    () => planificarTexto(porAlcance[alcance], propuestas, { quitar, texto, posicion }),
    [porAlcance, alcance, propuestas, quitar, texto, posicion],
  );

  const cerrar = (siguienteAbierto: boolean) => {
    if (!siguienteAbierto) {
      guardarUltimoTexto({ quitar, texto, posicion });
      setAlcanceElegido(null);
    }
    onAbiertoChange(siguienteAbierto);
  };

  const total = plan.cambios.length;
  const omitidos = [
    plan.yaLoTienen > 0 && `${cuantos(plan.yaLoTienen)} ya ${plan.yaLoTienen === 1 ? "tiene" : "tienen"} ese texto en esa posición`,
    plan.sinTextoAQuitar > 0 &&
      `${cuantos(plan.sinTextoAQuitar)} no ${plan.sinTextoAQuitar === 1 ? "tiene" : "tienen"} «${quitar.trim()}» ${posicion === "inicio" ? "al inicio" : "al final"}`,
    plan.quedarianVacios > 0 && `${cuantos(plan.quedarianVacios)} solo ${plan.quedarianVacios === 1 ? "tiene" : "tienen"} el texto que se quita`,
    plan.sinNumeroId > 0 && `${cuantos(plan.sinNumeroId)} sin Número ID`,
  ].filter(Boolean);

  return (
    <Sheet open={abierto} onOpenChange={cerrar}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-lg">
        <SheetHeader className="border-b">
          <SheetTitle>Añadir o quitar texto del Número ID</SheetTitle>
          <SheetDescription>
            Cambia el inicio o el final del «Número ID propuesto» de varios cursos. No se ejecuta nada: después puedes revisar y
            editar cualquier fila.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 p-4">
          <div className="space-y-1.5">
            <Label htmlFor="texto-quitado">Texto que se quita (opcional)</Label>
            <Input
              id="texto-quitado"
              value={quitar}
              onChange={(event) => setQuitar(event.target.value)}
              placeholder="Ej. -01"
              autoComplete="off"
              className="font-mono"
            />
            <p className="text-xs text-muted-foreground">
              Solo cambian los cursos que lo tengan exactamente así en la posición elegida; el resto no se toca.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="texto-anadido">Texto que se añade</Label>
            <Input
              id="texto-anadido"
              value={texto}
              onChange={(event) => setTexto(event.target.value)}
              placeholder="Ej. -2026-01"
              autoComplete="off"
              className="font-mono"
            />
            <p className="text-xs text-muted-foreground">
              Se añade tal cual: incluye el separador que quieras, como un guion. Déjalo vacío para solo quitar.
            </p>
          </div>

          <Opciones
            leyenda="En qué posición"
            nombre="posicion-texto"
            valor={posicion}
            onCambiar={setPosicion}
            opciones={[
              { valor: "inicio", etiqueta: "Al inicio" },
              { valor: "final", etiqueta: "Al final" },
            ]}
          />

          <Opciones
            leyenda="A qué cursos"
            nombre="alcance-texto"
            valor={alcance}
            onCambiar={setAlcanceElegido}
            opciones={[
              { valor: "todos", etiqueta: "Todos los consultados", detalle: porAlcance.todos.length },
              { valor: "mostrados", etiqueta: "Los que muestra el filtro", detalle: porAlcance.mostrados.length },
              { valor: "seleccionados", etiqueta: "Los seleccionados", detalle: porAlcance.seleccionados.length },
            ]}
          />

          {total > 0 && (
            <section className="space-y-2">
              <h3 className="text-sm font-medium">Así quedarían</h3>
              <ul className="divide-y rounded-lg border">
                {plan.cambios.slice(0, MAX_EJEMPLOS).map(({ curso, antes, despues }) => (
                  <li key={curso.id} className="space-y-0.5 px-3 py-2">
                    <p className="truncate text-xs text-muted-foreground">{curso.fullname}</p>
                    <p className="flex flex-wrap items-center gap-1.5 break-all font-mono text-xs">
                      <span>{antes}</span>
                      <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground" aria-label="pasa a" />
                      <span className="font-semibold">{despues}</span>
                    </p>
                  </li>
                ))}
              </ul>
              {total > MAX_EJEMPLOS && (
                <p className="text-xs text-muted-foreground">y {total - MAX_EJEMPLOS} más.</p>
              )}
            </section>
          )}

          {omitidos.length > 0 && (
            <p className="text-xs text-muted-foreground">No se tocan: {omitidos.join("; ")}.</p>
          )}

          {plan.demasiadoLargos > 0 && (
            <p className="text-xs font-medium text-destructive">
              {cuantos(plan.demasiadoLargos)} superaría{plan.demasiadoLargos !== 1 ? "n" : ""} los{" "}
              {LONGITUD_MAXIMA_IDNUMBER} caracteres y no se podría{plan.demasiadoLargos !== 1 ? "n" : ""} ejecutar.
            </p>
          )}

          {total > 0 && (
            <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50/70 px-3 py-2.5 text-xs text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/20 dark:text-amber-200">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Si un sistema externo empareja estos cursos por su Número ID, cambiarlo rompería ese vínculo. Confírmalo
              antes de ejecutar.
            </p>
          )}
        </div>

        <SheetFooter className="sticky bottom-0 border-t bg-background">
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {!texto.trim() && !quitar.trim()
              ? "Escribe un texto para ver cómo quedarían los cursos."
              : total === 0
                ? "Ningún curso cambiaría."
                : `${cuantos(total)} cambiaría${total !== 1 ? "n" : ""} y quedaría${total !== 1 ? "n" : ""} seleccionado${total !== 1 ? "s" : ""}.`}
          </p>
          <Button
            type="button"
            disabled={total === 0}
            onClick={() => {
              onAplicar(plan.cambios);
              cerrar(false);
            }}
          >
            Rellenar la tabla
          </Button>
          <Button type="button" variant="outline" onClick={() => cerrar(false)}>
            Cancelar
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

interface OpcionesProps<T extends string> {
  leyenda: string;
  nombre: string;
  valor: T;
  onCambiar: (valor: T) => void;
  opciones: { valor: T; etiqueta: string; detalle?: number }[];
}

function Opciones<T extends string>({ leyenda, nombre, valor, onCambiar, opciones }: OpcionesProps<T>) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium">{leyenda}</legend>
      {opciones.map((opcion) => (
        <label
          key={opcion.valor}
          className={cn(
            "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
            valor === opcion.valor ? "border-primary bg-primary/5" : "hover:bg-muted/50",
          )}
        >
          <input
            type="radio"
            name={nombre}
            value={opcion.valor}
            checked={valor === opcion.valor}
            onChange={() => onCambiar(opcion.valor)}
            className="h-3.5 w-3.5 accent-primary"
          />
          <span className="flex-1">{opcion.etiqueta}</span>
          {opcion.detalle !== undefined && (
            <span className="text-xs font-semibold tabular-nums">{opcion.detalle}</span>
          )}
        </label>
      ))}
    </fieldset>
  );
}
