/** Moodle devuelve los nombres de curso con los «&» escapados como «&amp;»
 *  (external_format_string), aunque los guarda sin escapar. Hay que deshacerlo
 *  antes de comparar o de volver a escribir el nombre, o quedaría «&amp;» en Moodle. */
export const nombreSinEscapar = (nombre: string) => nombre.replaceAll("&amp;", "&");
