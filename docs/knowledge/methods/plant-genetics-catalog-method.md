# Plant Genetics Catalog and Cross Planner

The garden and crop surface uses the shared genetics record engine with the persisted
plant catalog discriminator. Keep its entry, species fields and trait vocabulary
separate from cannabis tools and visibility controls. The app-readable plant policy
is `src/knowledge/plantGeneticsCatalog.ts`.

A label is enough to save a seed lot or cultivar. All provenance, species and earlier
parentage can remain unknown. Editing details must preserve earlier dated observations.
Published or package descriptions remain attributed claims, separate from direct
observations of a named plant or sample. Traits use names, values and units appropriate
to the user's species; the examples are prompts, never default measurements.

Parent selection searches the owner's saved plant records and stores stable record IDs.
Duplicate names remain distinguishable. Selection and search do not save a cross or
establish identity, compatibility or ancestry. The server validates ownership and catalog
for each referenced record and filters the catalog before applying a list limit.

Proposed pairings retain trait goals and missing evidence. Recording a cross is an explicit
separate event with its own ID and user-supplied date. Seed and pollen roles apply to the
recorded samples, without requiring male/female plants or inventing a missing parent.
Offspring links are explicit and authorized. A proposal alone never creates offspring,
and a recorded event does not establish successful fertilization or inherited traits.

The flowchart shows parent records, the proposal or event, and explicitly linked offspring.
It uses a vertical phone-width layout with a readable text equivalent. Unknown parentage
stays visible. The existing Pink Magic reference remains read-only and never fills in
the user's seed-lot ancestry or merges the separate Sakata namesake.

Verify the bounded synthetic tomato journey: label-only save/reload; optional provenance;
two dated sample observations; incomplete-parentage comparison; saved-library search and
parent selection; proposal reload with no invented event/offspring; explicit event and
offspring reload. Verify read retry and draft retention on save failure. Local fixtures or
presentation checks do not establish API persistence or hosted acceptance.
