import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "@/client/components/AppShell";
import { DirectionToggle, type Sense } from "@/client/components/DirectionToggle";
import { BackLink, PageHeader } from "@/client/components/PageHeader";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from "@/client/components/ui/field";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/client/components/ui/radio-group";
import { Textarea } from "@/client/components/ui/textarea";
import { errorMessage } from "@/client/lib/format";
import { createModel, getTemplates } from "@/serverFunctions/models";

export const Route = createFileRoute("/new")({
  loader: () => getTemplates(),
  head: () => ({ meta: [{ title: "New model · Decision Planner" }] }),
  component: NewModel,
});

const BLANK = "blank";

function NewModel() {
  const templates = Route.useLoaderData();
  const navigate = useNavigate();
  const [templateId, setTemplateId] = useState(BLANK);
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [sense, setSense] = useState<Sense>("minimize");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function pick(id: string) {
    setTemplateId(id);
    const template = templates.find((t) => t.id === id);
    if (!template) return;
    if (!nameTouched) setName(template.name);
    setDescription(template.description);
    setSense(template.sense);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const { id } = await createModel({
        data: {
          name,
          description,
          sense,
          templateId: templateId === BLANK ? null : templateId,
        },
      });
      await navigate({ to: "/models/$modelId", params: { modelId: id } });
    } catch (cause) {
      setError(errorMessage(cause));
      setPending(false);
    }
  }

  const options = [
    { id: BLANK, title: "Blank model", summary: "Add your own quantities and constraints." },
    ...templates,
  ];

  return (
    <AppShell>
      <PageHeader
        title="New model"
        backLink={<BackLink to="/">Models</BackLink>}
      />
      <form className="space-y-6" onSubmit={submit}>
        <section className="space-y-3">
          <h2 className="text-base font-semibold tracking-tight">Start from</h2>
          <RadioGroup value={templateId} onValueChange={(v) => pick(String(v))}>
            {options.map((option) => (
              <FieldLabel key={option.id} htmlFor={`template-${option.id}`}>
                <Field orientation="horizontal">
                  <RadioGroupItem id={`template-${option.id}`} value={option.id} />
                  <FieldContent>
                    <FieldTitle>{option.title}</FieldTitle>
                    <FieldDescription>{option.summary}</FieldDescription>
                  </FieldContent>
                </Field>
              </FieldLabel>
            ))}
          </RadioGroup>
        </section>

        <section className="space-y-4">
          <Field>
            <Label htmlFor="model-name">Name</Label>
            <Input
              id="model-name"
              data-testid="model-name"
              value={name}
              required
              maxLength={80}
              onChange={(event) => {
                setName(event.target.value);
                setNameTouched(true);
              }}
              className="bg-card"
            />
          </Field>
          <Field>
            <Label htmlFor="model-description">Description</Label>
            <Textarea
              id="model-description"
              data-testid="model-description"
              value={description}
              maxLength={500}
              onChange={(event) => setDescription(event.target.value)}
              className="bg-card"
            />
          </Field>
          <Field>
            <Label>Objective</Label>
            <div>
              <DirectionToggle value={sense} onChange={setSense} />
            </div>
          </Field>
        </section>

        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <Button type="submit" data-testid="create-model" pending={pending}>
          Create model
        </Button>
      </form>
    </AppShell>
  );
}
