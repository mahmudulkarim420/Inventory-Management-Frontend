import { Product } from "@/services/backend";

function getProductFamilyPrefix(name: string): string {
  const trimmed = name.trim();
  const alphaMatch = trimmed.match(/^([A-Za-z]+)/);
  if (alphaMatch) return alphaMatch[1].toUpperCase();
  const numMatch = trimmed.match(/^(\d+)/);
  if (numMatch) return numMatch[1];
  return trimmed.toUpperCase();
}

export function compareProductsNaturally(a: Product, b: Product): number {
  const familyA = getProductFamilyPrefix(a.name);
  const familyB = getProductFamilyPrefix(b.name);
  const familyCmp = familyA.localeCompare(familyB, undefined, {
    numeric: true,
    sensitivity: "base",
  });
  if (familyCmp !== 0) return familyCmp;

  return a.name.localeCompare(b.name, undefined, {
    numeric: true,
    sensitivity: "base",
  });
}
