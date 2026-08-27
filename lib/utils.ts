import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Merge class names, with later Tailwind utilities winning over earlier ones
 * of the same kind. The standard shadcn/ui helper — `components/ui/*` expects
 * it to live here.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
