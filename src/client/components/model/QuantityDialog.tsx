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
import { saveQuantity } from "@/serverFunctions/models";
import { readNumber, type ModelDetail, type QuantityRow } from "./types";

type Kind = QuantityRow["kind"];

export function QuantityDialog({
  model,
  quantity,
  onClose,
}: {
  model: ModelDetail;
  quantity: QuantityRow | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(quantity?.name ?? "");
  const [unit, setUnit] = useState(quantity?.unit ?? "");
  const [kind, setKind] = useState<Kind>(quantity?.kind ?? "continuous");
  const [lower, setLower] = useState(String(quantity?.lower ?? 0));
  const [upper, setUpper] = useState(
    quantity?.upper === null || quantity?.upper === undefined ? "" : String(quantity.upper),
  );
  const [cost, setCost] = useState(quantity ? String(quantity.cost) : "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const perUnit = model.sense === "maximize" ? "Value per unit" : "Cost per unit";

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await saveQuantity({
        data: {
          modelId: model.id,
          ...(quantity ? { id: quantity.id } : {}),
          name,
          unit,
          kind,
          lower: readNumber("Lower bound", lower, 0)!,
          upper: readNumber("Upper bound", upper, null),
          cost: readNumber(perUnit, cost, 0)!,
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
            <DialogTitle>{quantity ? "Edit quantity" : "Add quantity"}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-3">
            <Field className="col-span-2">
              <Label htmlFor="quantity-name">Name</Label>
              <Input
                id="quantity-name"
                data-testid="quantity-name"
                value={name}
                required
                maxLength={80}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Field>
              <Label htmlFor="quantity-unit">Unit</Label>
              <Input
                id="quantity-unit"
                data-testid="quantity-unit"
                value={unit}
                maxLength={30}
                placeholder="units"
                onChange={(event) => setUnit(event.target.value)}
              />
            </Field>
          </div>
          <Field>
            <Label>Type</Label>
            <div>
              <SegmentedToggle<Kind>
                showLabels
                value={kind}
                onChange={setKind}
                items={[
                  { value: "continuous", label: "Continuous", icon: null },
                  { value: "integer", label: "Whole number", icon: null },
                  { value: "binary", label: "Yes/no", icon: null },
                ]}
              />
            </div>
          </Field>
          {kind !== "binary" ? (
            <div className="grid grid-cols-2 gap-3">
              <Field>
                <Label htmlFor="quantity-lower">At least</Label>
                <Input
                  id="quantity-lower"
                  data-testid="quantity-lower"
                  inputMode="decimal"
                  value={lower}
                  onChange={(event) => setLower(event.target.value)}
                />
              </Field>
              <Field>
                <Label htmlFor="quantity-upper">At most</Label>
                <Input
                  id="quantity-upper"
                  data-testid="quantity-upper"
                  inputMode="decimal"
                  placeholder="No limit"
                  value={upper}
                  onChange={(event) => setUpper(event.target.value)}
                />
              </Field>
            </div>
          ) : null}
          <Field>
            <Label htmlFor="quantity-cost">{perUnit}</Label>
            <Input
              id="quantity-cost"
              data-testid="quantity-cost"
              inputMode="decimal"
              value={cost}
              placeholder="0"
              onChange={(event) => setCost(event.target.value)}
            />
          </Field>
          {error ? (
            <Alert variant="destructive" data-testid="form-error">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" type="button" />}>
              Cancel
            </DialogClose>
            <Button type="submit" data-testid="save-quantity" pending={pending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
