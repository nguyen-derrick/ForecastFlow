import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Conditional class names, with later Tailwind utilities beating earlier ones.
 *
 * Nothing in this app's own design system imports this. It exists because the
 * project is connected to v0, and every shadcn component v0 generates opens
 * with `import { cn } from "@/lib/utils"`. Without it, the first component
 * dropped into the repo fails to compile.
 *
 * `twMerge` is what makes `cn("p-2", "p-4")` resolve to `p-4` instead of
 * emitting both and letting stylesheet order decide — the same class of bug
 * that made a shared `w-full` in `inputClass` override a `w-24` at the call
 * site.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
