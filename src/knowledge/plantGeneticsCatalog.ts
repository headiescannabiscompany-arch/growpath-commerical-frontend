/** Plant-specific presentation and evidence policy. Persistence is owned by the shared genetics contract. */
export const plantGeneticsCatalog = {
  methodId: "plant-genetics-catalog",
  title: "Plant Genetics Catalog and Cross Planner",
  catalog: "plant",
  defaultEntryType: "seed_lot",
  entryTypes: ["seed_lot", "cultivar"],
  labelPrompt: "Seed lot or cultivar label",
  speciesPrompt: "Species (optional)",
  description:
    "Save garden and crop seed lots, add what you observe, and plan crosses from your saved plant library.",
  traitExamples: [
    { trait: "Fruit mass", unit: "g" },
    { trait: "Growth habit", unit: "" },
    { trait: "Harvest timing", unit: "days from a recorded starting event" },
    { trait: "Flower color", unit: "" }
  ],
  rules: [
    "A label is enough to save a seed lot. Species, provenance and parentage may remain unknown.",
    "Keep source descriptions separate from dated observations of a named plant or sample.",
    "Search and select saved records by stable ID. Names do not verify identity or compatibility.",
    "A proposed pairing is a plan. Record a cross and link offspring explicitly.",
    "Do not infer ancestors, inherited traits or successful fertilization from a plan, a photo or a source description."
  ],
  documentPath: "docs/knowledge/methods/plant-genetics-catalog-method.md"
} as const;
