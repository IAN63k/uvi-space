import { cn } from "@/lib/utils";

interface OpcionesRadioProps<T extends string> {
  leyenda: string;
  nombre: string;
  valor: T;
  onCambiar: (valor: T) => void;
  opciones: { valor: T; etiqueta: string; detalle?: number }[];
}

export function OpcionesRadio<T extends string>({ leyenda, nombre, valor, onCambiar, opciones }: OpcionesRadioProps<T>) {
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
