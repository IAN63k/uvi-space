import { AlertTriangle } from "lucide-react";

/** Aviso en línea de los módulos de gestión: `error` para lo que impide
 *  continuar, `aviso` para lo que conviene revisar sin bloquear. */
export function Aviso({ tono, children }: { tono: "error" | "aviso"; children: React.ReactNode }) {
  const clases =
    tono === "error"
      ? "border-rose-200 bg-rose-50/70 text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/20 dark:text-rose-300"
      : "border-amber-200 bg-amber-50/70 text-amber-800 dark:border-amber-800/40 dark:bg-amber-950/20 dark:text-amber-300";

  return (
    <div role={tono === "error" ? "alert" : undefined} className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${clases}`}>
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
