import React from "react";

import GeneticsCatalogScreen from "@/features/genetics/GeneticsCatalogScreen";
import { plantGeneticsCatalog } from "@/knowledge/plantGeneticsCatalog";

export default function PlantGeneticsCatalogRoute() {
  return (
    <GeneticsCatalogScreen
      catalog={plantGeneticsCatalog.catalog}
      title={plantGeneticsCatalog.title}
      defaultEntryType={plantGeneticsCatalog.defaultEntryType}
      showSpecies
      traitExamples={plantGeneticsCatalog.traitExamples
        .map(({ trait, unit }) => (unit ? `${trait} (${unit})` : trait))
        .join(", ")}
    />
  );
}
