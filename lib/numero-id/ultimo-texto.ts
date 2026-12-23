import type { CambioDeTexto } from "./anadir-texto";

const CLAVE = "uvi-space:numero-id:ultimo-texto";

const VACIO: CambioDeTexto = { quitar: "", texto: "", posicion: "final" };

/** Últimos textos usados en este navegador. Si no hay o no se pueden leer, vacíos. */
export function leerUltimoTexto(): CambioDeTexto {
  if (typeof window === "undefined") return VACIO;
  try {
    const guardado = JSON.parse(window.localStorage.getItem(CLAVE) ?? "null") as Partial<CambioDeTexto> | null;
    return {
      quitar: typeof guardado?.quitar === "string" ? guardado.quitar : "",
      texto: typeof guardado?.texto === "string" ? guardado.texto : "",
      posicion: guardado?.posicion === "inicio" ? "inicio" : "final",
    };
  } catch {
    return VACIO;
  }
}

export function guardarUltimoTexto(cambio: CambioDeTexto): void {
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(cambio));
  } catch {
    // Sin almacenamiento disponible solo se pierde la comodidad de recordarlo.
  }
}
