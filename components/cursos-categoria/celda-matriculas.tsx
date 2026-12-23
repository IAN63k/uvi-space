import { Loader2 } from "lucide-react";

import type { EstadoConteo } from "@/lib/cursos-categoria/types";

const FORMATO_NUMERO = new Intl.NumberFormat("es-CO");

export const formatearNumero = (valor: number) => FORMATO_NUMERO.format(valor);

/** Celda del conteo: cada estado se distingue a la vista y para lector de
 *  pantalla. El motivo de un fallo va en `title` para el cursor y en
 *  `aria-label` para teclado; la lista completa está además en el aviso
 *  agregado, porque `title` no se ve en pantallas táctiles. */
export function CeldaMatriculas({ conteo }: { conteo: EstadoConteo }) {
  switch (conteo.estado) {
    case "ok":
      return <span className="font-medium tabular-nums">{formatearNumero(conteo.total)}</span>;
    case "pendiente":
      return (
        <span className="inline-flex text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          <span className="sr-only">Contando…</span>
        </span>
      );
    case "error":
      return (
        <span
          tabIndex={0}
          title={conteo.mensaje}
          aria-label={`No se pudo contar: ${conteo.mensaje}`}
          className="cursor-help rounded px-1 font-medium text-rose-600 underline decoration-dotted underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-rose-400"
        >
          —
        </span>
      );
    case "sin-contar":
      return <span className="text-xs text-muted-foreground/70">Sin contar</span>;
  }
}
