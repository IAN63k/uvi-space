"use client";

import { useMemo, useState } from "react";
import { TriangleAlert } from "lucide-react";

import { AvisosTexto, EditorTexto, EjemplosTexto, cuantosCursos } from "@/components/numero-id/editor-texto";
import { OpcionesRadio } from "@/components/numero-id/opciones-radio";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { igualarNombreCorto, planificarTexto, type CambioTexto } from "@/lib/numero-id/anadir-texto";
import type { Propuestas } from "@/lib/numero-id/plan";
import type { Campo } from "@/lib/numero-id/types";
import { guardarUltimoTexto, leerUltimoTexto } from "@/lib/numero-id/ultimo-texto";

type Alcance = "todos" | "mostrados" | "seleccionados";
type OrigenCorto = "igual" | "otro";

interface AddTextPanelProps {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  cursos: CursoDeCategoria[];
  /** Cursos que pasan el filtro de la tabla. */
  mostrados: CursoDeCategoria[];
  hayFiltro: boolean;
  propuestas: Propuestas;
  seleccion: ReadonlySet<number>;
  onAplicar: (cambios: Record<Campo, CambioTexto[]>) => void;
}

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
  const [textoId, setTextoId] = useState(() => leerUltimoTexto("idnumber"));
  const [textoCorto, setTextoCorto] = useState(() => leerUltimoTexto("shortname"));
  const [alcanceElegido, setAlcanceElegido] = useState<Alcance | null>(null);
  // No se recuerda: cambiar el nombre corto se decide cada vez.
  const [conCorto, setConCorto] = useState(false);
  const [origenCorto, setOrigenCorto] = useState<OrigenCorto>("igual");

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
  const alcanzados = porAlcance[alcance];

  const planId = useMemo(
    () => planificarTexto(alcanzados, propuestas, "idnumber", textoId),
    [alcanzados, propuestas, textoId],
  );
  const planCorto = useMemo(
    () => planificarTexto(alcanzados, propuestas, "shortname", textoCorto),
    [alcanzados, propuestas, textoCorto],
  );
  const cambiosCorto = useMemo(() => {
    if (!conCorto) return [];
    return origenCorto === "igual" ? igualarNombreCorto(alcanzados, propuestas, planId.finales) : planCorto.cambios;
  }, [conCorto, origenCorto, alcanzados, propuestas, planId, planCorto]);

  const cerrar = (siguienteAbierto: boolean) => {
    if (!siguienteAbierto) {
      guardarUltimoTexto("idnumber", textoId);
      guardarUltimoTexto("shortname", textoCorto);
      setAlcanceElegido(null);
      setConCorto(false);
      setOrigenCorto("igual");
    }
    onAbiertoChange(siguienteAbierto);
  };

  const total = new Set([...planId.cambios, ...cambiosCorto].map(({ curso }) => curso.id)).size;

  return (
    <Sheet open={abierto} onOpenChange={cerrar}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-lg">
        <SheetHeader className="border-b">
          <SheetTitle>Añadir o quitar texto</SheetTitle>
          <SheetDescription>
            Cambia el inicio o el final del «Número ID propuesto» de varios cursos y, si quieres, su nombre corto. No se
            ejecuta nada: después puedes revisar y editar cualquier fila.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 p-4">
          <OpcionesRadio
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

          <section className="space-y-5 border-t pt-5" aria-labelledby="titulo-texto-numero-id">
            <h2 id="titulo-texto-numero-id" className="text-sm font-semibold">
              Número ID
            </h2>
            <EditorTexto campo="idnumber" valor={textoId} onCambiar={setTextoId} />
            <EjemplosTexto campo="idnumber" cambios={planId.cambios} />
            <AvisosTexto campo="idnumber" plan={planId} valor={textoId} />
            {planId.cambios.length > 0 && (
              <Advertencia>
                Si un sistema externo empareja estos cursos por su Número ID, cambiarlo rompería ese vínculo. Confírmalo
                antes de ejecutar.
              </Advertencia>
            )}
          </section>

          <section className="space-y-5 border-t pt-5">
            <div className="flex items-start gap-2.5">
              <Checkbox
                id="actualizar-nombre-corto"
                checked={conCorto}
                onCheckedChange={(valor) => setConCorto(valor === true)}
                className="mt-0.5"
              />
              <Label htmlFor="actualizar-nombre-corto" className="text-sm font-semibold leading-snug">
                Actualizar también el nombre corto
              </Label>
            </div>

            {conCorto && (
              <>
                <OpcionesRadio
                  leyenda="Qué nombre corto poner"
                  nombre="origen-nombre-corto"
                  valor={origenCorto}
                  onCambiar={setOrigenCorto}
                  opciones={[
                    { valor: "igual", etiqueta: "El mismo que el Número ID" },
                    { valor: "otro", etiqueta: "Otro: quitar o añadir texto al nombre corto actual" },
                  ]}
                />
                {origenCorto === "otro" && (
                  <EditorTexto campo="shortname" valor={textoCorto} onCambiar={setTextoCorto} />
                )}
                <EjemplosTexto campo="shortname" cambios={cambiosCorto} />
                {origenCorto === "otro" && <AvisosTexto campo="shortname" plan={planCorto} valor={textoCorto} />}
                {origenCorto === "igual" && cambiosCorto.length === 0 && (
                  <p className="text-xs text-muted-foreground">Ningún nombre corto cambiaría.</p>
                )}
                {origenCorto === "igual" && cambiosCorto.length > 0 && (
                  <Advertencia>
                    El nombre corto se reemplaza entero: se pierde todo lo que no esté en el Número ID, como el horario o
                    la convocatoria. Mira los ejemplos y guarda el CSV del resultado, que incluye los nombres anteriores.
                  </Advertencia>
                )}
                <p className="text-xs text-muted-foreground">
                  Si después editas a mano un Número ID en la tabla, su nombre corto no cambia solo.
                </p>
              </>
            )}
          </section>
        </div>

        <SheetFooter className="sticky bottom-0 border-t bg-background">
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {total === 0
              ? "Con estos datos ningún curso cambiaría."
              : `${cuantosCursos(total)} cambiaría${total !== 1 ? "n" : ""} y quedaría${total !== 1 ? "n" : ""} seleccionado${total !== 1 ? "s" : ""}.`}
          </p>
          <Button
            type="button"
            disabled={total === 0}
            onClick={() => {
              onAplicar({ idnumber: planId.cambios, shortname: cambiosCorto });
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

function Advertencia({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50/70 px-3 py-2.5 text-xs text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/20 dark:text-amber-200">
      <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
