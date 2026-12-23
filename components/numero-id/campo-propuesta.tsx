import type { KeyboardEvent } from "react";
import { Undo2 } from "lucide-react";

import { NOMBRE_CAMPO, type Campo } from "@/lib/numero-id/types";
import { cn } from "@/lib/utils";

interface CampoPropuestaProps {
  campo: Campo;
  courseId: number;
  /** Curso al que pertenece, para lectores de pantalla. */
  nombre: string;
  texto: string;
  cambia: boolean;
  editada: boolean;
  enConflicto: boolean;
  soloLectura: boolean;
  onCambiar: (valor: string) => void;
  onRestablecer: () => void;
  onTecla: (event: KeyboardEvent<HTMLInputElement>) => void;
}

/** Celda editable de la tabla. Los `data-*` los usa la tabla para moverse entre
 *  filas y saltar al siguiente conflicto. */
export function CampoPropuesta({
  campo,
  courseId,
  nombre,
  texto,
  cambia,
  editada,
  enConflicto,
  soloLectura,
  onCambiar,
  onRestablecer,
  onTecla,
}: CampoPropuestaProps) {
  return (
    <div className="flex items-center gap-1">
      <input
        data-propuesta={campo}
        data-course-id={courseId}
        data-conflicto={enConflicto}
        value={texto}
        readOnly={soloLectura}
        onFocus={(event) => {
          event.currentTarget.dataset.alEnfocar = event.currentTarget.value;
        }}
        onChange={(event) => onCambiar(event.target.value)}
        onBlur={(event) => {
          const recortado = event.target.value.trim();
          if (editada && recortado !== event.target.value) onCambiar(recortado);
        }}
        onKeyDown={onTecla}
        aria-label={`${NOMBRE_CAMPO[campo]} propuesto para ${nombre}`}
        aria-invalid={enConflicto || undefined}
        spellCheck={false}
        autoComplete="off"
        className={cn(
          "h-8 w-full min-w-[11rem] rounded-md border bg-background px-2 font-mono text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring read-only:bg-muted/40",
          enConflicto ? "border-destructive/60" : cambia ? "border-primary/50" : "border-input",
        )}
      />
      {editada && !soloLectura && (
        <button
          type="button"
          onClick={onRestablecer}
          aria-label={`Restablecer el ${NOMBRE_CAMPO[campo]} actual de ${nombre}`}
          title="Restablecer el valor actual"
          className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
