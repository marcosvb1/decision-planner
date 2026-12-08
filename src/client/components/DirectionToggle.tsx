import { TrendingDown, TrendingUp } from "lucide-react";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";

export type Sense = "minimize" | "maximize";

export function DirectionToggle({
  value,
  onChange,
}: {
  value: Sense;
  onChange: (value: Sense) => void;
}) {
  return (
    <SegmentedToggle<Sense>
      showLabels
      value={value}
      onChange={onChange}
      items={[
        { value: "minimize", label: "Minimize", icon: <TrendingDown /> },
        { value: "maximize", label: "Maximize", icon: <TrendingUp /> },
      ]}
    />
  );
}
