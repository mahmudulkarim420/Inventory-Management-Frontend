"use client";

import { useRef } from "react";
import { Loader2, Search, X } from "lucide-react";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  searching?: boolean;
  className?: string;
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search...",
  ariaLabel,
  searching = false,
  className = "",
}: SearchInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div
      className={`flex items-center gap-1.5 sm:gap-2 rounded-full bg-[#F5F6F8] px-3 py-1.5 border border-zinc-200/70 focus-within:border-[#0D7A47] focus-within:bg-white transition-colors ${className}`}
    >
      <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        className="flex-1 bg-transparent text-xs text-zinc-800 outline-none min-w-0 placeholder:text-zinc-400"
      />
      {searching && (
        <Loader2
          aria-label="Searching"
          className="h-3.5 w-3.5 shrink-0 animate-spin text-[#0D7A47]"
        />
      )}
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
          aria-label="Clear search"
          title="Clear search"
          className="rounded-full p-0.5 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 cursor-pointer shrink-0"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}
