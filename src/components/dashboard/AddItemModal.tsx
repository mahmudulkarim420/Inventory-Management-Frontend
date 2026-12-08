"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { X, PackagePlus } from "lucide-react";
import { productService } from "@/services/backend";
import { useToast } from "@/components/ui/ToastProvider";

interface AddItemModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export function AddItemModal({ open, onClose, onCreated }: AddItemModalProps) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [category, setCategory] = useState("GPU");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const overlayRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !overlayRef.current || !dialogRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        overlayRef.current,
        { opacity: 0 },
        { opacity: 1, duration: 0.22, ease: "power2.out" }
      );
      gsap.fromTo(
        dialogRef.current,
        { opacity: 0, y: 16, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: "power3.out" }
      );
    });
    return () => ctx.revert();
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;

    setSubmitting(true);
    try {
      const res = await productService.create({
        name: trimmedName,
        category: category.trim() || "Hardware",
        brand: brand.trim() || undefined,
        model: model.trim() || undefined,
        description: description.trim() || undefined,
      });
      toast.success(`Created product "${res.data.name}" in catalog.`);
      setName("");
      setBrand("");
      setModel("");
      setDescription("");
      onCreated();
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to create product."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/35 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-[24px] bg-white p-6 shadow-[0_24px_60px_rgba(15,23,42,0.18)] border border-zinc-200/80"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
              <PackagePlus className="h-4 w-4" strokeWidth={2} />
            </span>
            <div>
              <h2 className="text-[16px] font-semibold text-zinc-900">
                Create Product
              </h2>
              <p className="text-[12px] text-zinc-400">
                Adds a new SKU to your live catalog (/products)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label className="block text-[12px] font-medium text-zinc-600 mb-1">
              Product Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              placeholder="e.g. ASUS RTX 4070 Super Dual"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-[13.5px] text-zinc-900 outline-none focus:border-[#0D7A47] focus:bg-white transition-colors"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-zinc-600 mb-1">
                Category
              </label>
              <input
                type="text"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="GPU / CPU / SSD / RAM"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-[13.5px] text-zinc-900 outline-none focus:border-[#0D7A47] focus:bg-white transition-colors"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-zinc-600 mb-1">
                Brand
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="ASUS / Samsung"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-[13.5px] text-zinc-900 outline-none focus:border-[#0D7A47] focus:bg-white transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-zinc-600 mb-1">
                Model
              </label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="DUAL-RTX4070S"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-[13.5px] text-zinc-900 outline-none focus:border-[#0D7A47] focus:bg-white transition-colors"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-zinc-600 mb-1">
                Description
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional note"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-[13.5px] text-zinc-900 outline-none focus:border-[#0D7A47] focus:bg-white transition-colors"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2.5 pt-2">
            <Link
              href="/purchases"
              onClick={onClose}
              className="text-xs font-medium text-[#0D7A47] hover:underline"
            >
              Need to receive serial units? Go to Purchases →
            </Link>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full px-4 py-2 text-[13px] font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-full bg-[#0D7A47] px-5 py-2 text-[13px] font-semibold text-white shadow-[0_4px_14px_rgba(13,122,71,0.28)] hover:bg-[#096138] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? "Saving..." : "Save Product"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
