import type { getModel } from "@/serverFunctions/models";

export type ModelDetail = NonNullable<Awaited<ReturnType<typeof getModel>>>;
export type QuantityRow = ModelDetail["quantities"][number];
export type ConstraintRow = ModelDetail["constraints"][number];
export type RunRow = ModelDetail["runs"][number];

/** A typed number field: blank gives `blank`, anything else must be finite. */
export function readNumber(
  label: string,
  raw: string,
  blank: number | null,
): number | null {
  const text = raw.trim();
  if (text === "") return blank;
  const value = Number(text);
  if (!Number.isFinite(value)) throw new Error(`${label} must be a number`);
  return value;
}
