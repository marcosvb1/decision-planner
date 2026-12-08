import { defineEveryApp } from "@every-app/sdk";

export default defineEveryApp({
  id: "decision-planner",
  name: "Decision Planner",
  description:
    "Model an operational decision as quantities, limits and a goal, compute the best answer, and approve it as your team's plan.",
  icon: "/icon.svg",
  resources: {
    d1: ["DB"],
  },
});
