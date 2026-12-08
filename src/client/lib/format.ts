const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return number.format(value);
}

/** A stored UTC timestamp as "2026-11-23 10:43 UTC", the same on server and browser. */
export function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso.includes("T") ? iso : `${iso.replace(" ", "T")}Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

export const OP_SYMBOL = { "<=": "≤", ">=": "≥", "=": "=" } as const;

export const KIND_LABEL = {
  continuous: "Continuous",
  integer: "Whole number",
  binary: "Yes/no",
} as const;

export function errorMessage(cause: unknown): string {
  return cause instanceof Error && cause.message
    ? cause.message
    : "That didn't work. Try again.";
}

/** "2 Chairs + 1.5 Stools", from coefficients and quantity names. */
export function formatTerms(
  terms: { coef: number; name: string }[],
): string {
  if (terms.length === 0) return "0";
  return terms
    .map(({ coef, name }, i) => {
      const size = Math.abs(coef);
      const body = size === 1 ? name : `${formatNumber(size)} ${name}`;
      if (i === 0) return coef < 0 ? `−${body}` : body;
      return `${coef < 0 ? "−" : "+"} ${body}`;
    })
    .join(" ");
}
