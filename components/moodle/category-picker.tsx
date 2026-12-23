"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { ChevronDown, ChevronRight, Folder, FolderTree, Hash, ListChecks, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { MoodleConfig } from "@/lib/encrypted-local-storage";
import { fetchCategories, type CategoryItem } from "@/lib/matriculas/api";
import { cn } from "@/lib/utils";

export interface CategoriaElegida {
  id: number;
  nombre: string;
}

interface CategoryPickerProps {
  config: MoodleConfig | null;
  onConsultar: (categoria: CategoriaElegida, incluirSubcategorias: boolean) => void;
  cargando: boolean;
  deshabilitado: boolean;
  /** Ofrece también escribir el ID de la categoría, como primera opción. */
  permitirId?: boolean;
}

type Modo = "id" | "arbol";

/** ID escrito a mano, o null si no es un entero positivo. */
function leerId(texto: string): number | null {
  const limpio = texto.trim();
  if (!/^\d+$/.test(limpio)) return null;
  const id = Number(limpio);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** Elige una categoría a cualquier profundidad del árbol o, con `permitirId`,
 *  escribiendo su ID. En ese caso el nombre no se conoce hasta consultar: quien
 *  lo use debe tomarlo de la respuesta.
 *
 *  El selector de matrículas (CategoryTreeSelector) elige cursos, no categorías,
 *  y solo muestra cursos en las hojas; por eso los módulos que consultan una
 *  categoría completa usan este, que reutiliza la misma API de categorías. */
export function CategoryPicker({ config, onConsultar, cargando, deshabilitado, permitirId = false }: CategoryPickerProps) {
  const prefijo = useId();
  const [modo, setModo] = useState<Modo>(permitirId ? "id" : "arbol");
  const [textoId, setTextoId] = useState("");
  const [raices, setRaices] = useState<CategoryItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elegida, setElegida] = useState<CategoriaElegida | null>(null);
  const [incluirSubcategorias, setIncluirSubcategorias] = useState(false);

  useEffect(() => {
    if (!config) return;
    let vigente = true;
    fetchCategories(config, 0)
      .then((categorias) => vigente && setRaices(categorias))
      .catch((err: unknown) => vigente && setError(err instanceof Error ? err.message : "Error al cargar las categorías"));
    return () => {
      vigente = false;
    };
  }, [config]);

  const idEscrito = leerId(textoId);
  const idInvalido = textoId.trim() !== "" && idEscrito === null;
  const porId = idEscrito === null ? null : { id: idEscrito, nombre: `Categoría ${idEscrito}` };
  const categoria = modo === "id" ? porId : elegida;

  const enviar = (event: FormEvent) => {
    event.preventDefault();
    if (categoria && !deshabilitado && !cargando) onConsultar(categoria, incluirSubcategorias);
  };

  return (
    <form onSubmit={enviar} className="space-y-4">
      {permitirId && (
        <div role="group" aria-label="Cómo elegir la categoría" className="inline-flex gap-1 rounded-lg border bg-muted/30 p-1">
          <BotonModo activo={modo === "id"} onClick={() => setModo("id")}>
            <Hash className="h-3.5 w-3.5" aria-hidden /> Por ID
          </BotonModo>
          <BotonModo activo={modo === "arbol"} onClick={() => setModo("arbol")}>
            <FolderTree className="h-3.5 w-3.5" aria-hidden /> Por árbol
          </BotonModo>
        </div>
      )}

      {modo === "id" && (
        <div className="space-y-1.5">
          <Label htmlFor={`${prefijo}-id`} className="text-xs text-muted-foreground">
            ID de la categoría en Moodle
          </Label>
          <Input
            id={`${prefijo}-id`}
            inputMode="numeric"
            autoComplete="off"
            value={textoId}
            onChange={(event) => setTextoId(event.target.value)}
            placeholder="Ej. 128"
            disabled={deshabilitado}
            aria-invalid={idInvalido}
            aria-describedby={`${prefijo}-id-ayuda`}
            className="max-w-48"
          />
          <p
            id={`${prefijo}-id-ayuda`}
            className={cn("text-xs", idInvalido ? "text-destructive" : "text-muted-foreground")}
          >
            {idInvalido
              ? "El ID debe ser un número entero mayor que cero."
              : "Es el número que aparece en la dirección de la categoría: …/course/index.php?categoryid=128"}
          </p>
        </div>
      )}

      <fieldset className="space-y-1.5" hidden={modo !== "arbol"}>
        <legend className="mb-1.5 text-xs text-muted-foreground">
          Categoría de Moodle — despliega el árbol y elige una
        </legend>

        {error && (
          <p className="rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/20 dark:text-rose-300">
            {error}
          </p>
        )}

        {config && raices === null && !error && (
          <p className="flex items-center gap-2 px-1 py-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando categorías…
          </p>
        )}

        {raices && raices.length === 0 && (
          <p className="px-1 py-2 text-sm text-muted-foreground">El token no puede ver ninguna categoría.</p>
        )}

        {config && raices && raices.length > 0 && (
          <div className="max-h-72 overflow-y-auto rounded-lg border bg-muted/10 p-1.5">
            <ul role="list">
              {raices.map((categoria) => (
                <NodoCategoria
                  key={categoria.id}
                  config={config}
                  categoria={categoria}
                  elegidaId={elegida?.id ?? null}
                  onElegir={setElegida}
                  prefijo={prefijo}
                />
              ))}
            </ul>
          </div>
        )}
      </fieldset>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-2">
          <Checkbox
            id={`${prefijo}-incluir-subcategorias`}
            checked={incluirSubcategorias}
            onCheckedChange={(valor) => setIncluirSubcategorias(valor === true)}
          />
          <Label htmlFor={`${prefijo}-incluir-subcategorias`} className="text-sm font-normal">
            Incluir subcategorías
          </Label>
        </div>

        <Button
          type="submit"
          disabled={deshabilitado || cargando || !categoria}
        >
          {cargando ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <ListChecks className="mr-1.5 h-4 w-4" />}
          {cargando ? "Consultando…" : "Consultar cursos"}
        </Button>

        {modo === "arbol" && (
          <span className="text-sm text-muted-foreground" aria-live="polite">
            {elegida ? (
              <>
                Categoría: <span className="font-medium text-foreground">{elegida.nombre}</span>
              </>
            ) : (
              "Ninguna categoría elegida"
            )}
          </span>
        )}
      </div>
    </form>
  );
}

function BotonModo({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={onClick}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        activo ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

interface NodoCategoriaProps {
  config: MoodleConfig;
  categoria: CategoryItem;
  elegidaId: number | null;
  onElegir: (categoria: CategoriaElegida) => void;
  /** Aísla los ids y el grupo de radios de cada instancia del selector. */
  prefijo: string;
}

function NodoCategoria({ config, categoria, elegidaId, onElegir, prefijo }: NodoCategoriaProps) {
  const [abierta, setAbierta] = useState(false);
  const [hijas, setHijas] = useState<CategoryItem[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const alternar = async () => {
    setAbierta((previo) => !previo);
    if (hijas !== null || cargando) return;

    setCargando(true);
    setError(null);
    try {
      setHijas(await fetchCategories(config, categoria.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar las subcategorías");
    } finally {
      setCargando(false);
    }
  };

  const radioId = `${prefijo}-categoria-${categoria.id}`;
  const esElegida = elegidaId === categoria.id;

  return (
    <li>
      <div
        className={cn(
          "flex items-center gap-1 rounded-md pr-2 transition-colors",
          esElegida ? "bg-primary/10" : "hover:bg-accent",
        )}
      >
        <button
          type="button"
          onClick={() => void alternar()}
          aria-expanded={abierta}
          aria-label={`${abierta ? "Plegar" : "Desplegar"} ${categoria.name}`}
          className="rounded p-1.5 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {cargando ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : abierta ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </button>

        <input
          type="radio"
          id={radioId}
          name={`${prefijo}-categoria`}
          checked={esElegida}
          onChange={() => onElegir({ id: categoria.id, nombre: categoria.name })}
          className="h-3.5 w-3.5 accent-primary"
        />
        <label htmlFor={radioId} className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 py-1.5 pl-1 text-sm">
          <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden />
          <span className="truncate">{categoria.name}</span>
          <span className="ml-auto shrink-0 text-[11px] tabular-nums text-muted-foreground">
            {categoria.coursecount} curso{categoria.coursecount !== 1 ? "s" : ""} directo
            {categoria.coursecount !== 1 ? "s" : ""}
          </span>
        </label>
      </div>

      {abierta && (
        <div className="ml-3 border-l border-border/60 pl-2">
          {error && <p className="px-2 py-1 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
          {hijas?.length === 0 && <p className="px-2 py-1 text-xs text-muted-foreground">Sin subcategorías.</p>}
          {hijas && hijas.length > 0 && (
            <ul role="list">
              {hijas.map((hija) => (
                <NodoCategoria
                  key={hija.id}
                  config={config}
                  categoria={hija}
                  elegidaId={elegidaId}
                  onElegir={onElegir}
                  prefijo={prefijo}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}
