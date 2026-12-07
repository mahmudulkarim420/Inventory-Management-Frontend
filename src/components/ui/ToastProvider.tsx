"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import gsap from "gsap";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

type ToastVariant = "success" | "error" | "info";

interface ToastItem {
  id: string;
  variant: ToastVariant;
  message: string;
}

interface ToastContextValue {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

function ToastCard({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.fromTo(
        el,
        { y: 18, opacity: 0, scale: 0.94 },
        { y: 0, opacity: 1, scale: 1, duration: 0.3, ease: "power3.out" }
      );
    }

    const duration = item.variant === "error" ? 4800 : 3500;
    const timer = setTimeout(() => onDismiss(item.id), duration);
    return () => clearTimeout(timer);
  }, [item.id, item.variant, onDismiss]);

  const styles =
    item.variant === "success"
      ? "bg-white border-emerald-200/90 text-zinc-900"
      : item.variant === "error"
        ? "bg-white border-red-200/90 text-zinc-900"
        : "bg-zinc-900 border-zinc-800 text-white";

  const icon =
    item.variant === "success" ? (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E7F4ED] text-[#0D7A47]">
        <CheckCircle2 className="h-4 w-4" />
      </span>
    ) : item.variant === "error" ? (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
        <AlertCircle className="h-4 w-4" />
      </span>
    ) : (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-emerald-400">
        <Info className="h-4 w-4" />
      </span>
    );

  return (
    <div
      ref={cardRef}
      role="status"
      aria-live="polite"
      className={`pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 shadow-[0_14px_34px_rgba(15,23,42,0.14)] ${styles}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {icon}
        <p className="text-[13px] font-medium leading-snug break-words">
          {item.message}
        </p>
      </div>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="Dismiss notification"
        className={`rounded-full p-1 transition-colors cursor-pointer ${
          item.variant === "info"
            ? "text-zinc-400 hover:bg-white/10 hover:text-white"
            : "text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
        }`}
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback((variant: ToastVariant, message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, variant, message }]);
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({
      success: (msg) => push("success", msg),
      error: (msg) => push("error", msg),
      info: (msg) => push("info", msg),
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[100] flex w-[calc(100%-2.5rem)] max-w-sm flex-col gap-2.5">
        {toasts.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
