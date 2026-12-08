// Starting points for common operational decisions. Creating a model from
// one copies its rows into the member's own model.

type Kind = "continuous" | "integer" | "binary";

export interface Template {
  id: string;
  title: string;
  summary: string;
  name: string;
  description: string;
  sense: "minimize" | "maximize";
  quantities: {
    name: string;
    unit: string;
    kind: Kind;
    lower: number;
    upper: number | null;
    cost: number;
  }[];
  constraints: {
    name: string;
    op: "<=" | ">=" | "=";
    limit: number;
    terms: Record<string, number>;
  }[];
}

export const TEMPLATES: Template[] = [
  {
    id: "production-mix",
    title: "Production mix",
    summary: "Which products to make with limited machine hours and material.",
    name: "Production mix",
    description: "Profit-maximizing build plan for one week.",
    sense: "maximize",
    quantities: [
      { name: "Chairs", unit: "units", kind: "integer", lower: 0, upper: null, cost: 45 },
      { name: "Tables", unit: "units", kind: "integer", lower: 0, upper: null, cost: 80 },
      { name: "Bookcases", unit: "units", kind: "integer", lower: 0, upper: 30, cost: 110 },
    ],
    constraints: [
      { name: "Assembly hours", op: "<=", limit: 400, terms: { Chairs: 2, Tables: 4, Bookcases: 5 } },
      { name: "Finishing hours", op: "<=", limit: 220, terms: { Chairs: 1, Tables: 2, Bookcases: 4 } },
      { name: "Timber", op: "<=", limit: 1500, terms: { Chairs: 5, Tables: 12, Bookcases: 15 } },
      { name: "Chair orders", op: ">=", limit: 20, terms: { Chairs: 1 } },
    ],
  },
  {
    id: "batch-sizing",
    title: "Batch sizing",
    summary: "How much to run per batch when each setup has a fixed cost.",
    name: "Batch sizing",
    description: "Batch quantities and setups for two products on one line.",
    sense: "minimize",
    quantities: [
      { name: "Widget batch", unit: "units", kind: "continuous", lower: 0, upper: 800, cost: 2.5 },
      { name: "Gadget batch", unit: "units", kind: "continuous", lower: 0, upper: 600, cost: 3.2 },
      { name: "Widget setup", unit: "", kind: "binary", lower: 0, upper: 1, cost: 400 },
      { name: "Gadget setup", unit: "", kind: "binary", lower: 0, upper: 1, cost: 350 },
      { name: "Overtime", unit: "hours", kind: "continuous", lower: 0, upper: 40, cost: 55 },
    ],
    constraints: [
      { name: "Widget demand", op: ">=", limit: 300, terms: { "Widget batch": 1 } },
      { name: "Gadget demand", op: ">=", limit: 250, terms: { "Gadget batch": 1 } },
      { name: "Widgets need a setup", op: "<=", limit: 0, terms: { "Widget batch": 1, "Widget setup": -800 } },
      { name: "Gadgets need a setup", op: "<=", limit: 0, terms: { "Gadget batch": 1, "Gadget setup": -600 } },
      {
        name: "Line hours",
        op: "<=",
        limit: 40,
        terms: { "Widget batch": 0.05, "Gadget batch": 0.08, "Widget setup": 4, "Gadget setup": 4, Overtime: -1 },
      },
    ],
  },
  {
    id: "shift-staffing",
    title: "Shift staffing",
    summary: "How many people to put on each shift to cover demand at least cost.",
    name: "Shift staffing",
    description: "Daily shift plan covering every four-hour block.",
    sense: "minimize",
    quantities: [
      { name: "Early shift", unit: "people", kind: "integer", lower: 0, upper: null, cost: 180 },
      { name: "Day shift", unit: "people", kind: "integer", lower: 0, upper: null, cost: 170 },
      { name: "Late shift", unit: "people", kind: "integer", lower: 0, upper: null, cost: 190 },
      { name: "Night shift", unit: "people", kind: "integer", lower: 0, upper: null, cost: 230 },
    ],
    constraints: [
      { name: "Cover 06:00–10:00", op: ">=", limit: 6, terms: { "Early shift": 1 } },
      { name: "Cover 10:00–14:00", op: ">=", limit: 10, terms: { "Early shift": 1, "Day shift": 1 } },
      { name: "Cover 14:00–18:00", op: ">=", limit: 9, terms: { "Day shift": 1, "Late shift": 1 } },
      { name: "Cover 18:00–22:00", op: ">=", limit: 5, terms: { "Late shift": 1 } },
      { name: "Cover 22:00–06:00", op: ">=", limit: 3, terms: { "Night shift": 1 } },
      {
        name: "Headcount",
        op: "<=",
        limit: 30,
        terms: { "Early shift": 1, "Day shift": 1, "Late shift": 1, "Night shift": 1 },
      },
    ],
  },
  {
    id: "shipping-allocation",
    title: "Shipping allocation",
    summary: "Which site ships how much to each customer at the lowest freight cost.",
    name: "Shipping allocation",
    description: "Pallets from two sites to three customers.",
    sense: "minimize",
    quantities: [
      { name: "Site 1 to Customer A", unit: "pallets", kind: "integer", lower: 0, upper: null, cost: 4 },
      { name: "Site 1 to Customer B", unit: "pallets", kind: "integer", lower: 0, upper: null, cost: 6 },
      { name: "Site 1 to Customer C", unit: "pallets", kind: "integer", lower: 0, upper: null, cost: 9 },
      { name: "Site 2 to Customer A", unit: "pallets", kind: "integer", lower: 0, upper: null, cost: 5 },
      { name: "Site 2 to Customer B", unit: "pallets", kind: "integer", lower: 0, upper: null, cost: 3 },
      { name: "Site 2 to Customer C", unit: "pallets", kind: "integer", lower: 0, upper: null, cost: 7 },
    ],
    constraints: [
      {
        name: "Site 1 stock",
        op: "<=",
        limit: 120,
        terms: { "Site 1 to Customer A": 1, "Site 1 to Customer B": 1, "Site 1 to Customer C": 1 },
      },
      {
        name: "Site 2 stock",
        op: "<=",
        limit: 100,
        terms: { "Site 2 to Customer A": 1, "Site 2 to Customer B": 1, "Site 2 to Customer C": 1 },
      },
      { name: "Customer A order", op: ">=", limit: 80, terms: { "Site 1 to Customer A": 1, "Site 2 to Customer A": 1 } },
      { name: "Customer B order", op: ">=", limit: 70, terms: { "Site 1 to Customer B": 1, "Site 2 to Customer B": 1 } },
      { name: "Customer C order", op: ">=", limit: 50, terms: { "Site 1 to Customer C": 1, "Site 2 to Customer C": 1 } },
    ],
  },
  {
    id: "supplier-split",
    title: "Supplier split",
    summary: "How to split a purchase across suppliers on price, quality and capacity.",
    name: "Supplier split",
    description: "Raw material order split across three suppliers.",
    sense: "minimize",
    quantities: [
      { name: "Supplier A", unit: "kg", kind: "continuous", lower: 0, upper: 5000, cost: 2.1 },
      { name: "Supplier B", unit: "kg", kind: "continuous", lower: 0, upper: 3000, cost: 1.95 },
      { name: "Supplier C", unit: "kg", kind: "continuous", lower: 0, upper: 4000, cost: 2.4 },
    ],
    constraints: [
      { name: "Total needed", op: "=", limit: 8000, terms: { "Supplier A": 1, "Supplier B": 1, "Supplier C": 1 } },
      {
        name: "Usable yield",
        op: ">=",
        limit: 7680,
        terms: { "Supplier A": 0.98, "Supplier B": 0.94, "Supplier C": 0.99 },
      },
      {
        name: "Delivery days budget",
        op: "<=",
        limit: 40000,
        terms: { "Supplier A": 3, "Supplier B": 8, "Supplier C": 2 },
      },
    ],
  },
];
