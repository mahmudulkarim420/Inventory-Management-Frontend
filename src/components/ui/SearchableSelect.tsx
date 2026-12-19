"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";

export interface SearchableOption {
  value: string;
  label: string;
  sublabel?: string;
  keywords?: string;
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchableOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyOptionLabel?: string;
  emptyMessage?: string;
  required?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  variant?: "form" | "filter";
  className?: string;
  /** Optional async backend lookup invoked debounced as the user types */
  onSearch?: (query: string) => Promise<SearchableOption[] | void> | void;
  searchDebounceMs?: number;
}

interface PopoverPosition {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

const DROPDOWN_GAP = 6;
const ESTIMATED_POPOVER_HEIGHT = 276;
const VIEWPORT_MARGIN = 12;

export function SearchableSelect({
  value,
  onChange,
  options,
  placeholder = "Select...",
  searchPlaceholder = "Type to search...",
  emptyOptionLabel,
  emptyMessage = "No matching options",
  required = false,
  disabled = false,
  ariaLabel,
  variant = "form",
  className = "",
  onSearch,
  searchDebounceMs = 250,
}: SearchableSelectProps) {
  const inputId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [remoteOptions, setRemoteOptions] = useState<SearchableOption[] | null>(
    null
  );
  const [searching, setSearching] = useState(false);
  const [popoverPos, setPopoverPos] = useState<PopoverPosition | null>(null);

  const mergedOptions = useMemo(() => {
    if (!remoteOptions) return options;
    const byValue = new Map<string, SearchableOption>();
    for (const opt of options) byValue.set(opt.value, opt);
    for (const opt of remoteOptions) byValue.set(opt.value, opt);
    return Array.from(byValue.values());
  }, [options, remoteOptions]);

  const selectedOption = useMemo(
    () => mergedOptions.find((o) => o.value === value),
    [mergedOptions, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = !q
      ? mergedOptions
      : mergedOptions.filter((o) => {
          const haystack =
            `${o.label} ${o.sublabel || ""} ${o.keywords || ""}`.toLowerCase();
          return haystack.includes(q);
        });
    if (emptyOptionLabel && (!q || emptyOptionLabel.toLowerCase().includes(q))) {
      return [{ value: "", label: emptyOptionLabel }, ...list];
    }
    return list;
  }, [mergedOptions, query, emptyOptionLabel]);

  const updatePopoverPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;

    const spaceBelow = viewportHeight - rect.bottom - VIEWPORT_MARGIN;
    const spaceAbove = rect.top - VIEWPORT_MARGIN;
    const flipUp =
      spaceBelow < Math.min(ESTIMATED_POPOVER_HEIGHT, 220) &&
      spaceAbove > spaceBelow;

    const minWidth = Math.max(rect.width, 220);
    const width = Math.min(minWidth, viewportWidth - VIEWPORT_MARGIN * 2);
    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(rect.left, viewportWidth - width - VIEWPORT_MARGIN)
    );

    if (flipUp) {
      setPopoverPos({
        left,
        width,
        bottom: viewportHeight - rect.top + DROPDOWN_GAP,
        maxHeight: Math.max(140, Math.min(240, spaceAbove - 52)),
      });
    } else {
      setPopoverPos({
        left,
        width,
        top: rect.bottom + DROPDOWN_GAP,
        maxHeight: Math.max(140, Math.min(240, spaceBelow - 52)),
      });
    }
  }, []);

  // Position and focus search input when opened; update on scroll/resize
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      updatePopoverPosition();
      searchInputRef.current?.focus();
    });

    const handleReposition = () => {
      updatePopoverPosition();
    };
    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("resize", handleReposition);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("resize", handleReposition);
    };
  }, [open, updatePopoverPosition]);

  // Close on click outside (check both trigger container and portaled popover)
  useEffect(() => {
    if (!open) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const inContainer = containerRef.current?.contains(target);
      const inPopover = popoverRef.current?.contains(target);
      if (!inContainer && !inPopover) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, [open]);

  // Optional debounced backend search
  useEffect(() => {
    if (!open || !onSearch) return;
    const trimmed = query.trim();
    let cancelled = false;
    const handle = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await onSearch(trimmed);
        if (!cancelled && Array.isArray(res)) {
          setRemoteOptions(res);
        }
      } catch {
        // Keep local options on transient search failure
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, searchDebounceMs);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [open, query, onSearch, searchDebounceMs]);

  const handleSelect = (nextVal: string) => {
    onChange(nextVal);
    setOpen(false);
    setQuery("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0
          ? 0
          : (prev + 1) % filteredOptions.length
      );
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0
          ? 0
          : (prev - 1 + filteredOptions.length) % filteredOptions.length
      );
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const chosen = filteredOptions[highlightedIndex] ?? filteredOptions[0];
      if (chosen) {
        handleSelect(chosen.value);
      }
    }
  };

  const triggerClass =
    variant === "filter"
      ? "rounded-full border border-zinc-200/80 bg-[#F5F6F8] px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100/80"
      : "rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs sm:text-sm text-zinc-900";

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Hidden native input for HTML5 required validation */}
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value}
          onChange={() => {}}
          className="pointer-events-none absolute inset-0 h-0 w-0 opacity-0"
        />
      )}

      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || placeholder}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => {
          if (disabled) return;
          if (!open) {
            updatePopoverPosition();
          }
          setOpen((prev) => !prev);
          setHighlightedIndex(0);
        }}
        className={`flex w-full items-center justify-between gap-2 text-left outline-none transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${triggerClass} ${
          open
            ? "border-[#0D7A47] ring-2 ring-[#0D7A47]/15"
            : "focus:border-[#0D7A47]"
        }`}
      >
        <span
          className={`truncate ${
            selectedOption
              ? "text-zinc-900 font-medium"
              : value === "" && emptyOptionLabel
                ? "text-zinc-700"
                : "text-zinc-400"
          }`}
        >
          {selectedOption
            ? selectedOption.label
            : value === "" && emptyOptionLabel
              ? emptyOptionLabel
              : placeholder}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform ${
            open ? "rotate-180 text-[#0D7A47]" : ""
          }`}
        />
      </button>

      {open &&
        popoverPos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            role="listbox"
            style={{
              position: "fixed",
              left: `${popoverPos.left}px`,
              width: `${popoverPos.width}px`,
              top: popoverPos.top !== undefined ? `${popoverPos.top}px` : undefined,
              bottom:
                popoverPos.bottom !== undefined
                  ? `${popoverPos.bottom}px`
                  : undefined,
            }}
            className="z-[9999] rounded-2xl border border-zinc-200 bg-white shadow-[0_14px_36px_rgba(15,23,42,0.16)] overflow-hidden"
          >
            <div className="flex items-center gap-1.5 border-b border-zinc-100 px-3 py-2 bg-[#FAFBFB]">
              <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <input
                id={inputId}
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlightedIndex(0);
                }}
                onKeyDown={handleKeyDown}
                placeholder={searchPlaceholder}
                className="min-w-0 flex-1 bg-transparent text-xs text-zinc-900 outline-none placeholder:text-zinc-400"
              />
              {searching ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#0D7A47]" />
              ) : (
                query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setHighlightedIndex(0);
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                    className="rounded-full p-0.5 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )
              )}
            </div>

            <div
              style={{ maxHeight: `${popoverPos.maxHeight}px` }}
              className="overflow-y-auto p-1 thin-scrollbar"
            >
              {filteredOptions.length === 0 ? (
                <p className="py-4 px-3 text-center text-xs text-zinc-400">
                  {emptyMessage}
                </p>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIndex;
                  return (
                    <button
                      key={`${opt.value}-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => handleSelect(opt.value)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-[#E7F4ED] text-[#0D7A47] font-semibold"
                          : isHighlighted
                            ? "bg-zinc-100 text-zinc-900"
                            : "text-zinc-700 hover:bg-zinc-50"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate">{opt.label}</p>
                        {opt.sublabel && (
                          <p className="text-[10.5px] text-zinc-400 truncate">
                            {opt.sublabel}
                          </p>
                        )}
                      </div>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#0D7A47]" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
