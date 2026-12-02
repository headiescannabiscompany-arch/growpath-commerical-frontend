# Genetics Catalog and Cross Planner

Use the existing owner-scoped module ledger for private manual genetics records.
The cannabis and plant tools share versioned types, client, editor and flowchart,
with a persisted `plant` or `cannabis` discriminator. Filter that discriminator
before pagination and validate it on read and every related-record link. It does
not replace authenticated ownership. Preserve unrelated legacy Genetics Notes
and the reviewed read-only Genetics Inventory / Crop Lineage references.

Start with a label only. A pack, seed lot and cultivar have separate stable IDs;
names and similar appearance must not merge them. Unknown breeder, cultivar,
source, parentage and observations stay unknown. Optional identity and provenance
fields are user claims. Breeder and published trait claims require an attributed
source link and retain release/study scope and limitations. They are not measured
results for the user's seeds. Package and user claims remain labeled by source.

Direct observations require an actual plant link or user-supplied plant tag/sample
reference and an explicit observation date. Keep measurements, sensory notes and
subjective effects tied to that subject, with context and units. Do not infer
genetics, chemical identity or effects from a photograph. No AI request is part
of this manual workflow.

Search the saved seed library by label, breeder, cultivar or species and select
parents by stable ID. Compare provenance, sourced claims, observations and missing
information. Save trait goals as a proposed pairing. A proposal cannot become a
completed cross by a status change. Record a separate event with explicit date,
actual parent plant/sample references and optional proposal link. Link offspring
only by selecting existing authorized entries; no offspring are inferred or
created automatically. The flowchart and text equivalent distinguish parents,
proposed/recorded state and actual linked offspring. Goals do not guarantee traits.

Personal Cannabis proposals may also retain a parent as an inline reference label
with an explicit missing, ambiguous or future-cross status. Such references live
only on the proposed pairing, in the separate Future plans group. They never
create catalog entries, owned seed stock, parent-picker choices, actual plant
associations or offspring. Preserve the user's exact parent order and grouping;
do not resolve aliases or nested crosses by inference. Each slot holds either
one authorized saved record ID or one labeled reference, never both. Replacing
a reference requires explicit selection and a revision-checked save. Both parent
slots must be linked before recording a completed cross from the proposal; actual
plant/sample and event-date requirements still apply. Plant catalog behavior is
unchanged and does not accept these inline references.

Writes require an explicit Save action and server-validated payload. Edits carry
the saved revision and reject concurrent changes without silently overwriting.
Keep failed drafts available. Reopen by stable ID; an unconfirmed save must not
be presented as success. Catalog records remain Personal owner-only and reuse
existing module export/retention. Grow/plant associations must be authorized and
consistent. No Facility sharing, publishing, automatic tasks or paid AI is added.

The cannabis route and discovery entry use the existing structured cannabis
context controls. Opening the plant catalog or a reviewed crop reference never
enables cannabis-specific tools.
