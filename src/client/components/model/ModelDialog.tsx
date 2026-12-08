import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { DirectionToggle, type Sense } from "@/client/components/DirectionToggle";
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
import { Textarea } from "@/client/components/ui/textarea";
import { errorMessage } from "@/client/lib/format";
import { updateModel } from "@/serverFunctions/models";
import type { ModelDetail } from "./types";

export function ModelDialog({
  model,
  onClose,
}: {
  model: ModelDetail;
  onClose: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(model.name);
  const [description, setDescription] = useState(model.description);
  const [sense, setSense] = useState<Sense>(model.sense);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await updateModel({ data: { id: model.id, name, description, sense } });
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
            <DialogTitle>Edit model</DialogTitle>
          </DialogHeader>
          <Field>
            <Label htmlFor="edit-model-name">Name</Label>
            <Input
              id="edit-model-name"
              data-testid="model-name"
              value={name}
              required
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field>
            <Label htmlFor="edit-model-description">Description</Label>
            <Textarea
              id="edit-model-description"
              value={description}
              maxLength={500}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
          <Field>
            <Label>Objective</Label>
            <div>
              <DirectionToggle value={sense} onChange={setSense} />
            </div>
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
            <Button type="submit" data-testid="save-model" pending={pending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
