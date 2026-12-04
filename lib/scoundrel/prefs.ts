/** Scoundrel color accents. Missing means on, so the first visit is colored. */

export const SCOUNDREL_LOOK = "scoundrel-look";

export function scoundrelColorOn(value: unknown) {
  if (!value || typeof value !== "object" || !("color" in value)) return true;
  return Boolean((value as { color: unknown }).color);
}
