import { ArrowRight } from "lucide-react";

import { OpcionesRadio } from "@/components/numero-id/opciones-radio";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CambioDeTexto, CambioTexto, PlanTexto } from "@/lib/numero-id/anadir-texto";
import { NOMBRE_CAMPO, type Campo } from "@/lib/numero-id/types";
import { LONGITUD_MAXIMA } from "@/lib/numero-id/valor";

const MAX_EJEMPLOS = 5;

export const cuantosCursos = (n: number) => `${n} curso${n !== 1 ? "s" : ""}`;

interface EditorTextoProps {
  campo: Campo;
  valor: CambioDeTexto;
  onCambiar: (valor: CambioDeTexto) => void;
}

/** Qué se quita, qué se añade y en qué extremo de un campo. */
export function EditorTexto({ campo, valor, onCambiar }: EditorTextoProps) {
  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor={`texto-quitado-${campo}`}>Texto que se quita (opcional)</Label>
        <Input
          id={`texto-quitado-${campo}`}
          value={valor.quitar}
          onChange={(event) => onCambiar({ ...valor, quitar: event.target.value })}
          placeholder="Ej. -01"
          autoComplete="off"
          className="font-mono"
        />
        <p className="text-xs text-muted-foreground">
          Solo cambian los cursos que lo tengan exactamente así en la posición elegida; el resto no se toca.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`texto-anadido-${campo}`}>Texto que se añade</Label>
        <Input
          id={`texto-anadido-${campo}`}
          value={valor.texto}
          onChange={(event) => onCambiar({ ...valor, texto: event.target.value })}
          placeholder="Ej. -2026-01"
          autoComplete="off"
          className="font-mono"
        />
        <p className="text-xs text-muted-foreground">
          Se añade tal cual: incluye el separador que quieras, como un guion. Déjalo vacío para solo quitar.
        </p>
      </div>

      <OpcionesRadio
        leyenda="En qué posición"
        nombre={`posicion-texto-${campo}`}
        valor={valor.posicion}
        onCambiar={(posicion) => onCambiar({ ...valor, posicion })}
        opciones={[
          { valor: "inicio", etiqueta: "Al inicio" },
          { valor: "final", etiqueta: "Al final" },
        ]}
      />
    </div>
  );
}

export function EjemplosTexto({ campo, cambios }: { campo: Campo; cambios: CambioTexto[] }) {
  if (cambios.length === 0) return null;

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium">Así quedaría el {NOMBRE_CAMPO[campo]}</h3>
      <ul className="divide-y rounded-lg border">
        {cambios.slice(0, MAX_EJEMPLOS).map(({ curso, antes, despues }) => (
          <li key={curso.id} className="space-y-0.5 px-3 py-2">
            <p className="truncate text-xs text-muted-foreground">{curso.fullname}</p>
            <p className="flex flex-wrap items-center gap-1.5 break-all font-mono text-xs">
              <span>{antes || "vacío"}</span>
              <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground" aria-label="pasa a" />
              <span className="font-semibold">{despues}</span>
            </p>
          </li>
        ))}
      </ul>
      {cambios.length > MAX_EJEMPLOS && (
        <p className="text-xs text-muted-foreground">y {cambios.length - MAX_EJEMPLOS} más.</p>
      )}
    </section>
  );
}

/** Cursos que la operación deja como están y los que no se podrían ejecutar. */
export function AvisosTexto({ campo, plan, valor }: { campo: Campo; plan: PlanTexto; valor: CambioDeTexto }) {
  const nombre = NOMBRE_CAMPO[campo];
  const omitidos = [
    plan.yaLoTienen > 0 &&
      `${cuantosCursos(plan.yaLoTienen)} ya ${plan.yaLoTienen === 1 ? "tiene" : "tienen"} ese texto en esa posición`,
    plan.sinTextoAQuitar > 0 &&
      `${cuantosCursos(plan.sinTextoAQuitar)} no ${plan.sinTextoAQuitar === 1 ? "tiene" : "tienen"} «${valor.quitar.trim()}» ${valor.posicion === "inicio" ? "al inicio" : "al final"}`,
    plan.quedarianVacios > 0 &&
      `${cuantosCursos(plan.quedarianVacios)} solo ${plan.quedarianVacios === 1 ? "tiene" : "tienen"} el texto que se quita`,
    plan.sinValor > 0 && `${cuantosCursos(plan.sinValor)} sin ${nombre}`,
  ].filter(Boolean);

  return (
    <>
      {omitidos.length > 0 && (
        <p className="text-xs text-muted-foreground">
          No cambia el {nombre} de: {omitidos.join("; ")}.
        </p>
      )}
      {plan.demasiadoLargos > 0 && (
        <p className="text-xs font-medium text-destructive">
          {cuantosCursos(plan.demasiadoLargos)} superaría{plan.demasiadoLargos !== 1 ? "n" : ""} los{" "}
          {LONGITUD_MAXIMA[campo]} caracteres y no se podría{plan.demasiadoLargos !== 1 ? "n" : ""} ejecutar.
        </p>
      )}
    </>
  );
}
