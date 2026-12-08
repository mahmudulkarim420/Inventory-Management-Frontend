"use client";

import { useCallback, useEffect, useRef } from "react";
import gsap from "gsap";
import { X } from "lucide-react";

interface AnimatedModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function AnimatedModal({
  open,
  onClose,
  title,
  subtitle,
  icon,
  maxWidthClass = "max-w-lg",
  children,
}: AnimatedModalProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const isClosingRef = useRef(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const handleAnimatedClose = useCallback(() => {
    if (isClosingRef.current) return;
    if (
      !overlayRef.current ||
      !dialogRef.current ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      onCloseRef.current();
      return;
    }

    isClosingRef.current = true;
    gsap.to(dialogRef.current, {
      opacity: 0,
      y: 12,
      scale: 0.96,
      duration: 0.2,
      ease: "power2.in",
    });
    gsap.to(overlayRef.current, {
      opacity: 0,
      duration: 0.2,
      ease: "power2.in",
      onComplete: () => {
        isClosingRef.current = false;
        onCloseRef.current();
      },
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    isClosingRef.current = false;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleAnimatedClose();
    };
    window.addEventListener("keydown", onKeyDown);

    if (
      overlayRef.current &&
      dialogRef.current &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const ctx = gsap.context(() => {
        gsap.fromTo(
          overlayRef.current,
          { opacity: 0 },
          { opacity: 1, duration: 0.24, ease: "power2.out" }
        );
        gsap.fromTo(
          dialogRef.current,
          { opacity: 0, y: 20, scale: 0.94 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.34,
            ease: "back.out(1.4)",
          }
        );
      });
      return () => {
        ctx.revert();
        window.removeEventListener("keydown", onKeyDown);
      };
    }

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, handleAnimatedClose]);

  if (!open) return null;

  return (
    <div
      ref={overlayRef}
      onClick={handleAnimatedClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/35 backdrop-blur-[3px] p-4"
    >
      <div
        ref={dialogRef}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full ${maxWidthClass} rounded-[24px] bg-white p-6 shadow-[0_24px_60px_rgba(15,23,42,0.18)] border border-zinc-200/80 max-h-[90vh] overflow-y-auto thin-scrollbar`}
      >
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-zinc-100">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
                {icon}
              </span>
            )}
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-zinc-900 truncate">
                {title}
              </h2>
              {subtitle && (
                <p className="text-[12px] text-zinc-400 truncate">{subtitle}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleAnimatedClose}
            aria-label="Close modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}
