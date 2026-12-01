import React from "react";
import GeneticsCatalogScreen from "@/features/genetics/GeneticsCatalogScreen";

// The Personal tools layout applies the same structured cannabis-context gate as Genetics Inventory.
export default function CannabisGeneticsRoute() {
  return (
    <GeneticsCatalogScreen
      catalog="cannabis"
      title="Cannabis Genetics Catalog and Cross Planner"
      defaultEntryType="pack"
      traitExamples="Growth, aroma, flavor, profile or reported effects"
    />
  );
}
