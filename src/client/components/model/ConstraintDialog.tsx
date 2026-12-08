import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { Field } from "@/client/components/ui/field";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { errorMessage } from "@/client/lib/format";
import { saveConstraint } from "@/serverFunctions/models";
import { readNumber, type ConstraintRow, type ModelDetail } from "./types";

type Op = ConstraintRow["op"];

export function ConstraintDialog({
  model,
  constraint,
  onClose,
}: {
  model: ModelDetail;
  constraint: ConstraintRow | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(constraint?.name ?? "");
  const [op, setOp] = useState<Op>(constraint?.op ?? "<=");
  const [limit, setLimit] = useState(constraint ? String(constraint.limit) : "");
  const [coefs, setCoefs] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (constraint?.terms ?? []).map((t) => [t.quantityId, String(t.coef)]),
    ),
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const terms = model.quantities.flatMap((q) => {
        const coef = readNumber(`Coefficient for ${q.name}`, coefs[q.id] ?? "", 0)!;
        return coef === 0 ? [] : [{ quantityId: q.id, coef }];
      });
      await saveConstraint({
        data: {
          modelId: model.id,
          ...(constraint ? { id: constraint.id } : {}),
          name,
          op,
          limit: readNumber("Limit", limit, 0)!,
          terms,
        },
      });
      await router.invalidate();
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form className="space-y-4" onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>
              {constraint ? "Edit constraint" : "Add constraint"}
            </DialogTitle>
          </DialogHeader>
          <Field>
            <Label htmlFor="constraint-name">Name</Label>
            <Input
              id="constraint-name"
              data-testid="constraint-name"
              value={name}
              required
              maxLength={80}
              placeholder="Machine hours"
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Amount used per unit</legend>
            {model.quantities.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Add a quantity first.
              </p>
            ) : (
              model.quantities.map((q) => (
                <div key={q.id} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 truncate text-sm">{q.name}</span>
                  <Input
                    aria-label={`Coefficient for ${q.name}`}
                    inputMode="decimal"
                    placeholder="0"
                    className="w-28"
                    value={coefs[q.id] ?? ""}
                    onChange={(event) =>
                      setCoefs((prev) => ({ ...prev, [q.id]: event.target.value }))
                    }
                  />
                </div>
              ))
            )}
          </fieldset>
          <div className="flex items-end gap-3">
            <Field className="w-auto">
              <Label>Total must be</Label>
              <SegmentedToggle<Op>
                value={op}
                onChange={setOp}
                items={[
                  { value: "<=", label: "At most", icon: <span>≤</span> },
                  { value: ">=", label: "At least", icon: <span>≥</span> },
                  { value: "=", label: "Exactly", icon: <span>=</span> },
                ]}
              />
            </Field>
            <Field className="flex-1">
              <Label htmlFor="constraint-limit">Limit</Label>
              <Input
                id="constraint-limit"
                data-testid="constraint-limit"
                inputMode="decimal"
                required
                value={limit}
                onChange={(event) => setLimit(event.target.value)}
              />
            </Field>
          </div>
          {error ? (
            <Alert variant="destructive" data-testid="form-error">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" type="button" />}>
              Cancel
            </DialogClose>
            <Button type="submit" data-testid="save-constraint" pending={pending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
