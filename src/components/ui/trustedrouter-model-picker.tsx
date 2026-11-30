import {
  TRUSTEDROUTER_DEFAULT_MODEL,
  TRUSTEDROUTER_FALLBACK_MODELS,
  type TrustedRouterModelOption,
} from "@utils/trustedRouter";
import { ChevronDown, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "./button";
import { Input } from "./input";
import { cn } from "./utils";

interface TrustedRouterModelPickerProps {
  id?: string;
  value: string;
  onChange: (model: string) => void;
  baseUrl?: string;
  placeholder?: string;
  className?: string;
}

const MAX_VISIBLE_OPTIONS = 60;

export function TrustedRouterModelPicker({
  id,
  value,
  onChange,
  baseUrl,
  placeholder = TRUSTEDROUTER_DEFAULT_MODEL,
  className,
}: TrustedRouterModelPickerProps) {
  const [models, setModels] = useState<TrustedRouterModelOption[]>(TRUSTEDROUTER_FALLBACK_MODELS);
  const [source, setSource] = useState<"live" | "fallback">("fallback");
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadModels = useCallback(async (targetBaseUrl?: string) => {
    const listModels = window.electronAPI?.ai?.listModels;
    if (!listModels) return;

    setLoading(true);
    try {
      const result = await listModels({
        provider: "trustedrouter",
        baseUrl: targetBaseUrl?.trim() || undefined,
      });
      if (result?.models?.length) {
        setModels(result.models);
        setSource(result.source);
      }
    } catch {
      // Keep fallback models on failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(
      () => {
        void loadModels(baseUrl);
      },
      baseUrl ? 250 : 0
    );
    return () => clearTimeout(timer);
  }, [baseUrl, loadModels]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setIsFiltering(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const filteredModels = useMemo(() => {
    const query = isFiltering ? value.trim().toLowerCase() : "";
    if (!query) return models;
    return models.filter(
      (model) => model.id.toLowerCase().includes(query) || model.name.toLowerCase().includes(query)
    );
  }, [isFiltering, models, value]);

  const visibleModels = filteredModels.slice(0, MAX_VISIBLE_OPTIONS);

  return (
    <div ref={containerRef} className="relative space-y-1">
      <div className="flex gap-1">
        <Input
          id={id}
          value={value}
          placeholder={placeholder}
          className={cn("flex-1", className)}
          onFocus={() => {
            setOpen(true);
            setIsFiltering(false);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setIsFiltering(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              setIsFiltering(false);
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="shrink-0"
          title="Browse TrustedRouter models"
          onClick={() => {
            setOpen((prev) => !prev);
            setIsFiltering(false);
          }}
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="shrink-0"
          title="Refresh live TrustedRouter models"
          disabled={loading}
          onClick={() => void loadModels(baseUrl)}
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
        </Button>
      </div>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1 max-h-60 overflow-y-auto rounded-md border border-border bg-popover text-popover-foreground shadow-md">
          {visibleModels.length === 0 ? (
            <div className="px-3 py-2 text-xs text-muted-foreground">
              No matching catalog models. Press Enter or continue using &quot;{value}&quot;.
            </div>
          ) : (
            <>
              {visibleModels.map((model) => (
                <button
                  key={model.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChange(model.id);
                    setOpen(false);
                    setIsFiltering(false);
                  }}
                  className={cn(
                    "w-full px-3 py-1.5 text-left text-xs hover:bg-accent hover:text-accent-foreground flex items-center justify-between gap-2",
                    value === model.id && "bg-accent/60 font-medium"
                  )}
                >
                  <span className="truncate font-mono">{model.id}</span>
                  {model.name && model.name !== model.id && (
                    <span className="truncate text-[11px] text-muted-foreground">{model.name}</span>
                  )}
                </button>
              ))}
              {filteredModels.length > MAX_VISIBLE_OPTIONS && (
                <div className="border-t border-border px-3 py-1.5 text-[11px] text-muted-foreground">
                  Showing {MAX_VISIBLE_OPTIONS} of {filteredModels.length} models — type to filter
                </div>
              )}
            </>
          )}
        </div>
      )}

      <p className="text-[11px] text-muted-foreground">
        {loading
          ? "Loading live models from TrustedRouter..."
          : source === "live"
            ? `${models.length} live models & presets available`
            : "Presets: trustedrouter/auto, zdr, e2e, fast, cheap, free (or any model ID)"}
      </p>
    </div>
  );
}
