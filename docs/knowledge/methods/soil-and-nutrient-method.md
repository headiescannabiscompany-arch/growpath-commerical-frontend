# Soil and Nutrient Method

Soil is where water, air, biology, carbon and nutrient chemistry interact. Model base/compost/aeration, water holding/drainage, CEC/buffering, biology, carbon/nitrogen, nutrient forms, label and elemental analysis, release timing, pH/EC effects, K/Ca/Mg and phosphorus/micronutrient interactions, water quality and compost uncertainty.

Presets: 3-3-3 starter; 3-1-1 veg; 2-6-4 flower; 0.5-3-3 ripen only in the last week if needed. A 3-1-1 may combine a 1-1-1 slow base with two faster nitrogen units. Always show label ratio, elemental conversion, fast/medium/slow contribution, release timeline and uncertainty.

Peat/perlite, coco, 1:1:1 Coots-style, living soil and no-till require different irrigation assumptions. Official labels support guaranteed analysis/use rates, not superiority or long-term effectiveness.

## Canonical mix builders

GrowPathAI exposes two primary mix workflows:

- **Nutrient Mix Builder** is the canonical workflow for soluble feeds, dry nutrient blends and nutrient-composition planning. It uses verified guaranteed analysis, standard label N-P2O5-K2O interpretation, elemental P/K conversion, measured or disclosed density, batch and water context, nutrient form and release timing.
- **Soil Mix Builder** is the canonical workflow for base media, compost/castings, aeration, biochar, minerals and amendments. It evaluates physical structure, water and air behavior, buffering/CEC context, biology, nutrient forms, release timing and rest/cook planning.

Personal Tools presents these through one **Soil & Nutrient Mix Builders** entry. The chooser asks what the user is building, then opens exactly one of the two canonical builders. Products & Label Library is supporting input data, not a third builder. Nutrient chemistry, source comparison, dry-amendment and topdress calculations remain supporting workflows or deeper steps; they must not be presented as competing primary recipe builders.

Ingredient-label analysis is a protected-evidence workflow, not an authoritative label database. Analyze the retained user-selected original and source-bound diagnostic views, identify the exact evidence inspected, preserve an analysis receipt with limitations, and return extracted values only as a draft. The user must verify every guaranteed-analysis value against the retained original before it is marked label-verified. Missing or unreadable values remain unknown; AI must not infer a nutrient value, density, application rate, certification, crop approval or safety claim from generic product knowledge. Personal label records remain signed-in-user owned; Commercial and Facility inventory continue to be owned by their canonical inventory workflow rather than a parallel ingredient store.

Topdress planning is task-owned: users start it from Personal Tasks or a grow's Tasks workspace because its primary outputs are scheduled application, water-in, response and recheck tasks. Small pH/EC and VPD calculations remain available to AI, saved results and legacy deep links, but are not primary user-facing AI Tool cards. Personal users reach the dedicated VPD and pH/EC tools from the calculation library; Facility users reach VPD inside the canonical Environment Review and the pH/EC Range Check from the Facility Tool Library. Facility analysis, saved results, logs and task plans must retain the selected Facility scope rather than falling back to the member's Personal workspace. The Soil & Nutrient Batch Planner is Commercial-only because its purpose is production costing, bag counts, pull sheets, labor, packaging, inventory and margin.

## Assistant feeding-plan handoff

Carry the selected grow, Assistant question, reviewed notes and source references into the existing Feeding Schedule Planner. Conversation text remains an unverified draft. Show saved grow/journal dates with their source labels; a journal date or grow start date is not proof of a feeding event or flowering start. Leave unknown dates blank. Planned feeding and flowering dates are estimates selected by the user, and review-task due dates are explicit choices, never an automatic tomorrow default.

The user reviews and corrects notes, calendar dates and associations before explicitly saving a journal planning note or review task. These two targets support a whole-grow association, with an optional existing plant selected by name from that grow. A missing plant read must offer retry and Whole grow instead of an unexplained ID requirement. This does not relax plant requirements for other targets. Save the current reviewed snapshot; changed calculator inputs require a fresh calculation. Do not save a proposed schedule as a completed feed event or rewrite the grow's recorded stage dates. Source records and planned dates remain distinct in the saved notes and tool-run inputs/output.

## pH / EC range interpretation

The pH / EC Range Check is an interpretation and trend-recording workflow, not an exact adjuster-dose calculator. Preserve crop, medium, stage, EC unit, owner-entered target ranges, calibrated input/runoff readings, water source, alkalinity, calcium, magnesium, sodium, chloride, recent feed/topdress context, project linkage and limitations. Blank readings and context remain missing.

High or low runoff EC and upward or downward pH drift are multi-cause signals. Discuss salt or dryback concentration, uptake versus supply, retention, alkalinity and carbonate buffering, media/root-zone activity, fertilizer effects, sampling method and meter calibration without naming one cause as proven. Do not calculate pH Up/Down dose unless product concentration, water volume and relevant buffering context are established in a dedicated dosing workflow.

## Commercial production batch calculation

The Commercial Soil & Nutrient Batch Planner is deterministic and uses no AI credits for production math. Require an explicit batch volume, bag size, volume unit, purpose, traceable batch name, and at least one ingredient. Blank quantity, cost, label analysis, shrinkage, margin, lot, or inventory values remain unknown; never coerce them to zero or substitute demo values.

Calculate a blended label N-P2O5-K2O estimate only when every ingredient has a positive quantity, complete label analysis, and one compatible quantity unit. Keep label values separate from elemental P and K conversions. A partial known-cost subtotal may be shown, but total cost, cost per bag, retail price, and margin remain unknown until all inputs needed by that result are present.

Inventory comparison is review-only. Compare required and available quantities only when their units match, report shortages, unknown availability, and unit mismatches, and never decrement stock or assign a lot during calculation. The reviewed result may then create an owner-scoped Commercial production batch and linked tasks for pull/lot verification, mixing and actuals, bag/label/QA, inventory review, cleanup, and staging or hold.

Saved recipes remain owner-scoped and may be revised, compared, cloned, or archived without rewriting their recorded version history. Converting a recipe to a storefront item creates an owned draft with zero stock, zero price, and an explicit not-for-sale state; it does not publish a product or enable checkout. Converting a recipe to a production batch creates a planned formula snapshot and never mutates inventory. A client-supplied storefront must belong to the recipe owner, and a Facility batch requires active Facility owner or manager access; staff and viewers cannot create it.

“Science-backed” means that the calculation model, inputs, evidence quality and uncertainty are visible. It is not an effectiveness or superiority claim. Verified labels, manufacturer documents, calibrated measurements, water analysis, representative soil/substrate or compost laboratory tests and recorded crop response take precedence over presets and assumptions. Never invent missing analysis, density, compatibility, uptake or response data.

## Dry batch mass and kitchen measures

Keep dry batch mass (lb, oz, g or kg) separate from application/dilution water volume.
Scale existing ingredient mass proportions to the explicit dry target; never silently
reformulate them to meet the historical N-P2O5-K2O target. Two pounds is 907.18474 g.
Calculate the weight-based label estimate from the entered analyses, and identify it
as an estimate rather than a verified product guarantee or feeding rate. Preset target,
calculated analysis and batch total are separate facts; do not hardcode an actual result.

Weight-to-volume conversion requires positive ingredient-specific bulk density and
a measured, manufacturer or lab source reference. Generic cups-per-pound defaults
cannot authorize kitchen measures. Owner-approved built-in ingredient-specific preset
densities may provide approximate kitchen measures only with explicit GrowPath preset
density estimate provenance; never relabel them measured or manufacturer-verified.
Changing a preset ingredient identity or density clears that provenance.
Unknown density leaves the weight visible. Dry volume input without that evidence
must request density or weight; the existing disclosed liquid-density fallback remains
limited to liquid dosing. A source selection records user evidence, not independent verification.

Use U.S. customary cups (236.5882365 mL), 16 tablespoons per cup and 3 teaspoons per
tablespoon. Round the display once to the nearest quarter teaspoon, then carry whole
units into cups and tablespoons. Use ¼, ½ and ¾ fractions; show tiny positive amounts
as less than ¼ tsp with an instruction to weigh. Rounded kitchen measures never feed
back into mass, nutrient totals, saved calculations or scaling. Preserve the full mass,
density provenance, target/unit and approximate measure in saved/revised/cloned results
and existing copy/share payloads. Changed inputs invalidate the displayed calculation.

Unit reference: NIST Handbook 44 Appendix C, reviewed 2026-12-06:
https://www.nist.gov/system/files/documents/2024/01/14/NIST%20HB%2044%202024%20Appendix%20C%20General%20Tables%20of%20Units%20of%20Measurement.pdf
This unit standard supplies no ingredient density, recipe verification or application rate.

Present Ingredient | Weigh | Approximate kitchen measure as a readable mobile table.
Disclose target versus calculated batch mass and the signed spoon-rounding mass gap
(and percent) when every row has density evidence. Any missing density makes the
spoon-based total incomplete, not a zero contribution. Show estimated label analysis,
its target and differences in percentage points; neither is label/lab verification.

Show dry-dust safety before measuring, above the recipe table and in copy/share:
Dry nutrients can create dust. Mix outdoors or in a well-ventilated area. Wear a well-fitting particulate respirator, such as a NIOSH-approved N95. Follow each product label and safety data sheet.
Product-specific protection requirements take precedence. An N95 example does not establish protection against gases/vapors or all products.


## Soil batch measurements
Soil Mix Builder scales entered bulk volume percentages and amendment rates. Include
biochar within the 100% bulk total; never silently renormalize an overfilled formula.
Bulk volume is before amendments, water, settling and compaction. Show each named
bulk material or premix and each amendment with its batch amount and units. A premix
name supplies no internal component split. Reference recipes do not automatically
set the operational fields. Rates for mineral/biology notes remain missing until entered.
Keep weight-based and volume-based amendment rates distinct. No cross-conversion or
target nutrient guarantee is possible without ingredient-specific density/analysis.
US cups/spoons may be displayed to the nearest quarter teaspoon; retain unrounded
quantities for scaling and saving. Use NIST Handbook 44 (2026), Appendix C for units:
https://www.nist.gov/system/files/documents/2025/12/30/appc-26-HB44-20251222.pdf
A timed-out calculation or record save may have completed remotely. Preserve inputs,
end the waiting state, and direct the user to Saved Runs before manual retry; never
automatically repeat the write. Older saved outputs remain readable without inventing
amendment quantities absent from their snapshots.
