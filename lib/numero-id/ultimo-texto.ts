import type { CambioDeTexto } from "./anadir-texto";
import type { Campo } from "./types";

const CLAVE: Record<Campo, string> = {
  idnumber: "uvi-space:numero-id:ultimo-texto",
  shortname: "uvi-space:numero-id:ultimo-texto-nombre-corto",
};

const VACIO: CambioDeTexto = { quitar: "", texto: "", posicion: "final" };

/** Últimos textos usados en este navegador. Si no hay o no se pueden leer, vacíos. */
export function leerUltimoTexto(campo: Campo): CambioDeTexto {
  if (typeof window === "undefined") return VACIO;
  try {
    const guardado = JSON.parse(window.localStorage.getItem(CLAVE[campo]) ?? "null") as Partial<CambioDeTexto> | null;
    return {
      quitar: typeof guardado?.quitar === "string" ? guardado.quitar : "",
      texto: typeof guardado?.texto === "string" ? guardado.texto : "",
      posicion: guardado?.posicion === "inicio" ? "inicio" : "final",
    };
  } catch {
    return VACIO;
  }
}

export function guardarUltimoTexto(campo: Campo, cambio: CambioDeTexto): void {
  try {
    window.localStorage.setItem(CLAVE[campo], JSON.stringify(cambio));
  } catch {
    // Sin almacenamiento disponible solo se pierde la comodidad de recordarlo.
  }
}
