# Commercial Workflow

## Dispensary discovery availability

The October 21 owner direction pauses public dispensary discovery. Its UI and
direct public search/store/profile/inventory/share/handoff paths stay unavailable
under the fixed release-level guard; account roles, URLs and environment flags do
not reopen them. Preserve saved storefronts, products and owner authoring, but
label public previews unavailable rather than claiming saved publication is live
discovery. Never silently reclassify an existing dispensary as a general store.
Ordinary horticulture commerce, separate course discovery/learning and existing
purchase/refund access remain independent. Exact course links may continue to
Courses only after the existing identity/publication/visibility checks; a failed
ordinary storefront read is still an error, not permission for a fallback.
See the cannabis-visibility policy for the paused-versus-preserved boundary.

## Business plan and sales navigation

Commercial More must expose Storefront, Products, My Storefront Offers, Orders,
and Account Billing as separate existing destinations. Product orders, protected
download aggregates and bank payouts are different records, not interchangeable
sales totals. Courses remain available to eligible Personal and Commercial authors
within existing plan limits; a new creator signup is not required. Navigation
must not grant a plan, change workspace, start payment, publish or certify seller
readiness. Preserve existing menus, server permissions and regulated-product gates.

The shared AI-credit widget follows the Facility method's display-only availability
rule in every workspace: checking and unavailable reads are not zero credits, while
a returned numeric zero stays visible. Do not change plans, credits or scoped reads.

Public plan copy may describe existing workflows, but proposed provider changes,
tips and course gifting remain explicitly planned until their own acceptance and
release. Do not publish an unformed company or unapproved bank as the operator.

Profile’s Upgrade Account screen treats plan setup and subscription status
as independent reads for the signed-in session. A failed read offers
read-only Retry and preserves the selected billing interval and successful
read. Discard another session's results. Only existing verified price and
access controls can expose self checkout, and Retry cannot start a
checkout or a gift quote.

## Standard Feed campaign withdrawal

Your campaigns is an explicitly opened, authenticated owner list for standard Feed
campaigns, including scheduled and withdrawn records. It is not the public Feed or
the separate Marketing Planner. Listing these records never records impressions or
clicks. Unknown/failed reads are not an empty list; provide single-flight read-only
Refresh and pagination, label retained snapshots, and preserve unsaved authoring.
Account, session, workspace and Facility role changes discard earlier records and
confirmation state and invalidate late reads/writes, including a return to the same
account after an intervening change. Never put session credentials into a UI key.

The exact authenticated author may explicitly Unpublish a standard campaign after
an in-page confirmation names it. This is a withdrawal-only exception for an owner
whose paid plan has ended: it does not grant creation, editing, analytics access or
republication. Facility-bound campaigns additionally retain current Owner/Manager
membership checks. Quarantine, account mutation restrictions, moderation and legal
preservation controls remain authoritative; platform Admin is not another author's
owner. Harvest publications retain their separate source-bound withdrawal engine.

Withdrawal sets the existing cancelled lifecycle state (shown as Unpublished),
removes fresh public Feed/share-preview/event eligibility and retains the campaign
and recorded analytics. It never deletes files, source products, history or other
campaigns, changes purchase eligibility, or republishes. Previously copied/cached
content cannot be recalled. The owner's list retains the record after reload.
Duplicate withdrawal is idempotent. An uncertain write offers state recovery, not
automatic resubmission or false success; further writes wait for a successful read.

Public campaign author data includes only the existing public display name and
identifier, never account legal name, email, role, plan or subscription status. Do not use email
as a display-name fallback, including against an older API response. Preserve
deliberately published external/contact links and campaign destinations.
Owner lists may show a safe Unavailable moderation state, but internal case reasons,
reviewer identities and preservation/quarantine identifiers remain server-side.

Commercial External Channels and Public Links are More-menu offshoots. Their page
Back control returns explicitly to `/home/commercial/more`, including after reload
or when tab history points at Dashboard. Ordinary shared-page history behavior
remains unchanged. Returning never connects a provider, publishes or edits a link.

Public checkout configuration never overrides an explicit checkout denial or a
transactionAccess value of purchase_intent_only or requires_exact_route_review.
Apply that precedence even when legacy checkout URLs, price IDs or enabled hints
coexist. Interest-only transaction state also suppresses external purchase links,
even without the older purchaseIntentEnabled flag. Keep normal external links
independent of GrowPath-only checkout denial; stock and payment readiness remain
server-authoritative. This does not activate inventory checkout or alter records.

Public product detail uses a single-flight read-only Retry after a failed catalog
read, while retaining the owning-store return (or directory for an incomplete
store address). Failed/malformed catalogs are unavailable, not product-not-found.
Only a readable catalog can establish that its product is absent. Bind product
reads to route and viewer session; discard prior snapshots and late completions
after a context change or unmount. Recovery never buys or submits interest.

Individual public storefront reads offer a visible, single-flight read-only Retry
and a store-directory return after failure. Failed or unavailable reads must not
claim an empty catalog or expose product/share actions. Bind the loaded catalog
to the current store and viewer session, hide earlier results immediately when
that context changes, and ignore late completions after navigation or unmount.
This recovery does not publish, purchase, refund, submit interest or change access.

## Public shopping navigation

Public storefronts offer separately named Share Store and Copy Store Link controls.
Copy rebuilds only the public storefront route, without checkout or filter state;
clipboard failure exposes a selectable URL rather than claiming success or opening
another destination. Apply the public-copy-sharing method's scope and late-response
rules without changing publication, purchase, or entitlement state.

Campaign authoring must wait for the current image preview to load before saying
Ready to publish or enabling Publish. Failed image reads provide a read-only Retry
and explain that the seller can choose another image. URI changes and retries
invalidate old image callbacks, including A-to-B-to-A changes. Preserve all other
unsaved fields. Preview success verifies this device can display the image now;
it does not establish permanent storage, rights, destination eligibility, or actual
publication, and Retry never uploads, changes the product, or publishes a campaign.

Shared Grow Interest choices expose their current checked state on web and native,
and the collapsible picker exposes its expanded state. Web Space toggles a focused
choice once per press without scrolling; Enter and pointer input retain the normal
press path. Preserve all other tier selections and existing available options.
These controls change only the current form value until its existing save action;
they do not save profile preferences or change access/content-visibility rules.

Grow-specific Commercial task queues follow the shared grow-history read-recovery
rule: failed reads are not empty lists, Retry is read-only, failed post-write
refreshes label previous tasks separately from successful writes, and late
grow/workspace responses cannot replace the current queue. Task permissions,
source destinations and payloads remain unchanged.

Commercial Brand Profile summaries and public links use successfully loaded saved records, never unfinished inputs. Canonical boolean isPublished takes precedence over legacy status text for the saved visibility display; this does not change publication payloads or permissions. Pending/failed initial reads remain unknown and cannot enable editing or Save. Single-flight Retry restores the saved form. Lock inputs during a save, retain failed drafts, distinguish confirmed writes from failed follow-up reads, label retained snapshots, and ignore unmounted/superseded completions. Existing billing, payout and privacy controls remain separate and unchanged.

Commercial Product Trials and their linked-record choices remain unknown until
the combined trial/product/line/batch/evidence-run read succeeds. Pending or failed
reads must not claim an empty trial list or missing saved links. Both ordinary
and concept-trial creation wait for that successful read. Single-flight Retry
preserves the unfinished trial, notes and hypothetical-price draft and makes no
write. Existing payloads, prices, artwork approval and publication rules remain unchanged.

Commercial Evidence Run list counts and linked-record choices remain unknown until
the combined runs/products/lines/batches read succeeds. Pending and failed initial
reads must not claim zero runs, no saved records, or a create-first prerequisite.
Keep the existing single-flight Retry and preserve the unfinished form. Creation
still waits for a successful read; a read-only retry never creates or publishes
evidence. Existing record payloads and public-share readiness rules are unchanged.

Standalone Commercial Plant Diagnosis (without grow, plant, or saved-run retry context) returns Back to Commercial Tools explicitly rather than using unrelated tab history. Context-linked diagnosis and Personal/Facility navigation retain their existing history policy. This navigation does not run AI, save evidence, create a task, or change workspace access.

Commercial Tasks keeps unknown initial reads separate from an empty queue. Pending or failed initial reads must not claim zero tasks or show empty sections. Failed reads offer single-flight read-only Retry without clearing the unfinished task form; failed later pages retain earlier tasks and retry the same offset. A failed post-write refresh retains explicitly labeled previous records and exposes its read error separately from successful write feedback. Post-write reads supersede earlier reads; unmounted results are ignored. Existing task payloads, scheduling, completion and source-link rules remain unchanged.

Commercial Product detail editing and record-specific tools require a successfully loaded product with a saved scalar identity matching the requested product. Pending, missing, malformed, mismatched, and superseded reads must not expose blank Save/Publish controls or infer draft/readiness state. Initial failures retain safe list/storefront returns and a single-flight read-only Retry. Ignore late reads after navigation or unmount. These guards do not change product payloads, prices, publication rules, or seller permissions.

Commercial Product label edits save the visible form values, including deliberately cleared text and lists. Keep the edited label fields and their `specs` copies consistent; never restore a cleared value from the prior record. Preserve unedited specification keys. Fields persisted exclusively in `specs` (N-P2O5-K2O, guaranteed analysis, ingredients, application rate, directions, warnings, document links and batch/lot) use canonical key presence in both the editor and saved-details view: an explicit empty canonical value remains empty; a legacy top-level value is used only when the canonical key is absent. The `npk` key precedes its `labelNpk` alias. Independently persisted `unitSize` retains its existing top-level precedence. Publish validation uses the same current label values as Save, so an old size/weight cannot satisfy a cleared required field. A published product with a recorded size must restore that size or explicitly unpublish before clearing it; unrelated edits to a grandfathered published record already missing size remain permitted. Failed or blocked saves retain the draft for explicit retry. Clearing label text does not change prices, payment configuration, permissions, or publication requirements.

The Commercial Products catalog distinguishes an unknown initial read from a successful empty catalog. Counts remain unknown and saved-product empty/publication guidance stays hidden until a successful read. Provide a single-flight read-only Refresh/Retry that preserves unsaved form values, ignores unmounted read completions, and labels retained saved products during refresh and after failure. Product creation and catalog-derived writes wait for a successful current read; refresh cannot overlap an active write. Preserve existing product payloads, prices, publication and purchase-interest rules. This read-recovery check is not acceptance of the whole product-authoring workflow.

Commercial Analytics labels retained snapshots during refresh and after failure; successful retry clears that notice. An explicitly empty currency breakdown must not render a blank revenue line. With no recorded orders or amount, show No recorded revenue; if orders or a legacy amount exist but the explicit currency breakdown is empty, show Recorded revenue unavailable rather than invent a currency or zero. Preserve separate recorded currency amounts and existing legacy fallback when the currency map is absent. This is presentation only, not a payout calculation or ledger mutation.

Marketing Planner totals are unknown until its existing plans/product-lines read succeeds. Never turn pending or failed data into zero plans or a create-first empty message. Provide a single-flight read retry that preserves the draft and labels retained previous plans/totals after refresh failure. Post-create refresh supersedes an older read. This does not execute ad spend or change plan payloads, prices, publication rules or navigation.

The shared Feed/Campaigns list distinguishes pending, failed, successful-empty and filtered-no-match reads. An unavailable read never claims no campaigns or invites the first publication. Provide a visible single-flight read-only retry, preserve the unpublished form, and label previously loaded same-query results after refresh failure. Ignore superseded query and unmounted read completions; never display a prior query's list as the new filter's result. This does not change campaign publication, placements, prices or recorded analytics calculations.

The Storefront Offers owner screen must not label a pending or failed initial read as No offers yet or No offers found. Keep creation controls unavailable until a successful initial load, provide error/retry feedback, and retain explicitly labeled last-successful records after refresh failure. Its Sales and Analytics tabs follow the same readiness boundary: do not render Content Performance or the Create offers to build analytics empty message before a successful initial read. Switching tabs must not create another read or any write; a failed refresh retains labeled previous summaries and the aggregate-versus-payout disclaimer. Refreshing or writing disables the duplicate empty-state Create action as well as the primary control. Preserve existing publication, delivery, price and checkout rules.

The Commercial dashboard distinguishes pending reads, retryable failures (including not found), and successfully loaded empty or configured workspaces. Do not show missing setup, Draft, or zero activity before a valid response. Preserve static navigation while unknown values use placeholders. Retry is single-flight; session/account changes and unmount invalidate old results. Do not reuse another session's dashboard cache. This read-only presentation does not change saved records or checkout eligibility.

The Commercial dashboard's publication summary uses the saved boolean `isPublished`, matching Storefront settings and public reads. A conflicting legacy `status` or `storefrontStatus` cannot override that boolean; legacy status is a compatibility fallback only when the boolean is absent. Displaying this state never publishes a record or establishes checkout eligibility.

- Ordinary product checkout on storefront cards and product detail is single-flight per mounted page. Repeated or cross-card Buy actions cannot send overlapping requests or duplicate checkout-click analytics. Keep the lock until the original request settles; a route, loaded product/catalog, account, session or hydration change permanently invalidates its client result, even if the original context returns. Ignore late success, missing-URL and failure results after invalidation or unmount, including feedback after an awaited external URL opener. This does not cancel a server-created checkout or undo navigation already dispatched. Preserve readable server errors, missing-URL/opening failure recovery and a deliberate fresh retry after settlement. Buy eligibility is checkout configuration, not a stock guarantee: inventory rollout, availability and reservations remain server-authoritative; do not display internal stock counts, invent availability or change purchase-interest/regulated rules.
- Public Product details show the short description only when it differs exactly from the full description. Preserve both distinct values in their existing order, including case or whitespace differences. This is a display-only rule: never rewrite saved descriptions, the owner editor, sharing, purchase-interest or checkout behavior to remove repeated text.
- Discover previews have visible previous/next controls and a scrollbar; the preview is a bounded selection, not complete inventory.
- View all Products, Offers & Trials opens `/products`, preserving the discovery query. Use only the existing public API and its published/visibility rules. Show the limit (up to 50 products and 50 trials per search), never invent totals or pagination.
- Use the separate product/trial lists so reserved trial slots in the mixed preview do not hide returned products. Link each item to its canonical detail/store and the full owning store collection.
- Discover Product Open and purchase-interest sign-in share one canonical destination from the raw saved scalar `storefrontSlug` and saved Product ID, validated by the strict public-product return parser. Prefer the backend's `id`; optional `_id` and `productId` aliases must be scalar, valid and nonconflicting. Missing or malformed identity cannot be repaired from a product slug, title, content ID or `publicHref`. Ignore Product `publicHref`, even when valid identity exists. Invalid Open returns to `/products`; invalid interest continuation uses plain sign-in. Preserve other Discover destinations, including trial anchors. Opening a card or signing in never submits interest or starts checkout.
- Product details expose All products from this store near the heading. Existing-customer purchase-interest sign-in preserves a strict canonical public product return path, never an arbitrary URL. This does not certify new-account email-verification return continuity.
- An ordinary product Buy action, on both storefront cards and product detail, waits for authentication hydration. For a signed-out shopper it opens sign-in, with a return only when the loaded storefront slug and resolved saved product identity form a validated canonical public product path. Invalid identity falls back to plain sign-in. Do not create checkout or record a checkout-click event before authentication, and never automatically buy after sign-in. Existing signed-in checkout, purchase-interest and regulated-product rules remain unchanged.
- A strict canonical public product or course destination may continue through signup. Preserve the accepted Free-only legacy fallback: after successful verification-required signup without a token or confirmed server storage, retain only an email-bound path, version, expiry and revision in the existing single same-origin browser slot for up to one hour. Legacy product-only APIs reject course records without modifying storage. Never store credentials, verification tokens, claim tokens, course content, access or transaction state. Accept only the existing product and shared/storefront-course route grammars without trimming, decoding or repairing input.
- The account-owned continuation extension stores that optional navigation intent only on successful verification-required signup. Keep it hidden from ordinary user/administrative projections and email URLs; verification emails remain token-only. Bind the strict path, original signup plan/mode, one-hour expiry and revision to that exact account and authentication lifecycle. Resend cannot replace or extend it. New clients create no second local copy when server storage is confirmed; retire only a captured matching older local revision. After this successful signup, the Sign in link carries email only, allowing deliberate matching login to recover and consume the server intent instead of bypassing it with a new explicit destination.
- Recover account-owned navigation only after deliberate successful sign-in and a matching settled authenticated session, using an uncached token-bound self read. A Free intent consumes only the captured unexpired revision before returning; a paid intent retains guild-to-walkthrough setup and its existing checkout/workspace action. The walkthrough offers a separate explicit Return to product/course control and consumes only on that choice. Immediate-session paid signup carries only a strict browsing path through guild/walkthrough navigation; immediate-session Free signup retains its existing guild flow. Explicit validated next/claim destinations take precedence and do not consume unrelated saved state. Failed optional recovery cannot block ordinary login or checkout; uncertain consumption is not replayed automatically. Account/session/route changes and unmount discard late responses, including A-to-B-to-A changes. Re-fetch ordinary destination access; no automatic buy, enrollment, paid unlock, interest submission or return-after-payment guarantee. Account cleanup/export follows private-state policy; expiry never uses a TTL index on the whole User document. Local implementation is distinct from hosted mail/cross-device acceptance and release evidence.
- Preserve purchase-interest disclosures, sale/regulated-product checks, and checkout rules. Navigation cannot place an order, submit interest, or expose seller management to shoppers.
- The public store directory loads its existing published, non-dispensary browse results on entry without requiring a known name or technical slug. Keep the bounded result limit explicit, preserve submitted searches in the URL, provide Clear and Retry, distinguish no matches from load failure, and ignore superseded responses. Dispensary/location search is paused under the October 21 availability rule; default browsing never requests location or enables transactions.
- Storefront owner mutations require a successful storefront load. A failed initial lookup or related load must not expose a savable blank create form. Public previews use only the persisted storefront slug; typing an unsaved slug never changes a public destination. Retry restores the verified saved record before enabling writes.

Feed campaign performance comes from recorded impressions, destination clicks, explicit downstream conversions, hides, and reports. Aggregate performance by campaign, eligible placement, and matched grow interest; never infer a conversion from an impression or claim causation from audience overlap.

Feed campaign placement must preserve the primary job of each page. The Personal home command center uses no supplemental side rail: Free may show one clearly labeled promotion near the top and one after the workspace content, while paid plans show at most one clearly labeled promotion near the top. Never place a middle campaign on Personal home or let campaign density narrow or displace the grow, alert, task, and journal workspace.

Commercial Feed/Campaigns authoring uses one page-level heading. Campaign types and filters must be named single-choice controls, placements must be named multi-select controls, and publish must be a named button. Expose checked or disabled state so keyboard and assistive-technology users receive the same review and publishing workflow. The review must distinguish an unpublished draft's planned post-publish status from its current state, and campaign filters must use user-facing labels instead of raw API values.

A published Product's Create Campaign action carries only its saved identity in the route. Resolve it against the signed-in seller's current catalog and published storefront before opening the unsaved form; absent, private, unpublished or unavailable sources cannot seed it. Include the saved storefront slug so the existing View Product destination opens the product rather than a store search. Carry saved name, description, image, grow interests and explicit content flags without generated claims or copied price/purchase URLs. Require the seller to review and explicitly publish. Ignore late reads after product/account changes, preserve subsequent form edits, and never change the source product or automatically create a campaign. Back from this product handoff, including its loading/error state, returns explicitly to Products rather than depending on tab history.

Commercial tab navigation must expose only the active screen to web keyboard and assistive-technology navigation. Initialize screen detachment at the application root so inactive tab routes are removed from layout and focus order instead of relying on `aria-hidden` around still-focusable descendants. When a route renders its own page heading, hide the duplicate navigator header and keep exactly one level-one heading. At compact widths, keep the active secondary workspace represented in the tab bar and provide a named More destination that links every workspace omitted from the primary tabs; never remove a Commercial destination without a visible replacement path.

Commercial campaign, live-event, production, trial, and task dates use the shared date picker with direct year, month, and day selection. Timed events also expose hour and minute selection. Persist stable ISO date or local date-time values while presenting readable dates; never require an ordinary Commercial user to type an ISO date string.

Standard Feed campaign authoring interprets its start/end selections in the displayed
device timezone and reuses the existing strict timezone converter before sending
explicit ISO instants. Validation, planned status and setup-task campaign timestamp
metadata use the same instants. Reject invalid, nonexistent or ambiguous clock-change
times visibly without publishing, creating a task with invalid timing, or clearing the
draft. This form alone opts in to local-calendar quick dates with an explicit time
(midnight for date-only shortcuts); its all-day setup-task due date remains the
selected calendar date. Do not alter other scheduler callers, recurrence/reminder
delivery, backend parsing or previously stored campaigns for this correction.

Commercial grow tools that require grow context must never link to an empty `growId`. When
the workspace has no grow, keep the tools visibly gated by that prerequisite and provide a
named Create Grow action. Once a grow exists, integrations, reports, journals, timelines,
tasks and AI actions must carry that exact authorized grow identity.

At compact widths, shared page content and campaign rails must remain in normal document flow without flex shrink or overlap. A campaign card must never cover, intercept, or displace a Commercial form control.

Commercial Product Lines must use one level-one page heading, level-two headings for authoring, saved lines, and guidance sections, and level-three headings for individual saved lines. Hide the duplicate navigator header when the page provides that hierarchy.

Product Lines and Product Batches keep initial list totals and linked choices unknown until their reads succeed. A failed read must not claim an empty list or missing saved links. Creation waits for successful loading; Batch AI prefill also waits for its combined saved-record read. Read-only Retry preserves unfinished fields and existing payloads, calculations, publication rules and permissions.

Inventory Support keeps item and stock totals unknown until its initial read succeeds. During refresh or after refresh failure, retained records and totals are explicitly labeled as previously loaded; they are not current stock verification. Keep search text, existing per-unit calculations, canonical import/movement rules and independent full-audit access unchanged.

Commercial Product Line creation and detail editing are single confirmed writes. Prevent duplicate load, create, and save requests; disable the edited fields while a write is active; preserve the owner's draft after failure; expose progress, success, retry, and error feedback inside the page; and keep a Commercial-safe back destination. Never clear an unsaved Product Line draft, submit it twice, or depend on a native-only alert for a create or update failure.

Product Line detail editing requires a successfully loaded record whose saved identity matches the requested line. Missing, failed, malformed, mismatched, or superseded loads must not expose an editable blank record or permit Save; preserve safe list/storefront returns and a retry path. Public line browsing recognizes the supported singular and plural product-line link fields, including `productLineIds`, without adding unrelated products or relaxing public visibility and transaction rules.

The Soil & Nutrient Batch Planner must use one level-one page heading, level-two headings for metrics, authoring, saved batches, and guidance sections, and level-three headings for individual saved batches. Keep Product Batches as the navigation destination label, preserve the user-facing planner name on the page, and hide the duplicate navigator header.

Commercial Product Trials must use one level-one page heading, level-two headings for authoring, saved trials, evidence collection, claim guidance, and publishable-result guidance, and level-three headings for individual saved trials. Hide the duplicate navigator header when the page provides that hierarchy.

Commercial Product Trial Evidence Runs must use one level-one page heading, distinct level-two headings for overview metrics, authoring, saved runs, advanced planning, evidence-to-claim guidance, and the trial setup checklist, and level-three headings for individual saved evidence runs. Hide the duplicate navigator header and do not reuse one generic section title for different evidence jobs.

Commercial Inventory Support must use one level-one page heading, level-two headings for stock overview, scope guidance, and inventory records, and level-three headings for individual saved records. Hide the duplicate navigator header. Authorized write entry points must be named actionable controls: the create action must identify that it creates an inventory support record, preserve the Commercial inventory-write capability check, and route to the canonical `/home/commercial/inventory/new` form; do not render a visually clickable but semantically generic control.

Commercial Product Trial creation must prefer readable, owner-scoped choices from saved Products, Product Lines, Product Batches, and Product Trial Evidence Runs. Show the record name and selected state, provide the appropriate create action when a record type is empty, and keep direct record-ID entry behind an explicitly labeled advanced control. Never require an ordinary Commercial user to find or paste database IDs for the primary trial-linking workflow.

Commercial Product Trial creation is a single confirmed write. Plant count, when supplied, must be a positive whole number. Prevent duplicate loads and creates, disable conflicting fields and linked-record choices while saving, retain a failed draft, and expose loading, retry, progress, success, and error states inside the page on every supported platform.

Commercial Product Trial detail, claim-safe review, and claim-readiness task creation are mutually exclusive single-flight writes. Lock both editing surfaces and the task action while any write is active, retain failed detail/review drafts, keep each task linked to the exact trial evidence context, and announce loading, retry, progress, success, and failure in page. Never allow one fast repeated action to create duplicate reviews, updates, or evidence tasks.

Commercial Product Batch creation must use the same readable linking pattern for saved Products, Product Lines, and Product Trial Evidence Runs. Preserve optional unlinked states and correct empty-state creation paths, and keep direct record-ID entry behind an explicitly labeled advanced control. Never make copied database IDs the primary path for connecting a production batch to its Commercial records.

Commercial Product Batch creation and AI prefill are separate single-flight operations. Batch volume and estimated cost, when supplied, must be finite non-negative values rather than silently disappearing from a submitted record. Disable conflicting fields and choices while either operation is active, preserve owner-entered values when AI leaves a field unknown, retain the full draft after failure, include general production notes, and show progress, success, retry, and errors in the page.

Commercial Product Batch detail editing and production-task creation are mutually exclusive single-flight writes. A blank estimated cost remains unknown and a supplied cost must be finite and non-negative; never turn a blank into zero or silently omit an invalid value. Lock the detail fields and task action while either request is active, retain failed edits, and keep production tasks linked to the exact batch, product, line, and evidence-run context.

Commercial Product Trial Evidence Run creation must use readable, owner-scoped choices from saved Products, Product Lines, and Product Batches. Preserve optional unlinked states, provide the correct creation path when a record type is empty, use named public-share choices with readable guidance, and keep direct record-ID entry behind an explicitly labeled advanced control. Never require an ordinary Commercial user to find or paste database IDs or interpret a raw public-share status code while creating an evidence run.

Commercial Product Trial Evidence Run loading, creation, and detail editing must be single-flight. A supplied plant count must be a positive whole number; do not silently omit an invalid value. Lock conflicting fields and linked-record choices while a write is active, retain failed create and detail drafts, add a created record to the current list without an ambiguous second request, and expose loading, retry, progress, success, and failure in page. Detail status and public-share readiness use named constrained choices, and `public_ready` means reviewed evidence readiness rather than automatic publication. Do not expose contextual AI actions until the exact saved evidence-run record has loaded.

Commercial Inventory Support creation must offer named item-type choices and readable, owner-scoped selectors for saved Products and Product Trial Evidence Runs. When a selectable record type is empty, route to its canonical creation page; keep custom types and direct product, ingredient, genetics, and evidence-run IDs behind an explicitly labeled advanced control. Never make opaque record IDs or undocumented type values the default inventory setup workflow.

Commercial catalog import is a review-first draft workflow. CSV and PDF selection, parsing, extraction, and draft creation must be single-flight, preserve the selected source name, lock conflicting fields and actions while work is active, and show readable in-page progress, success, informational fallback, and failure feedback on web and mobile. A device that cannot directly read a selected CSV must retain the paste-and-preview path instead of depending on a native-only alert. PDF extraction requires a protected uploaded source URL, and every proposed row remains unpublished until the owner reviews and separately publishes the resulting product.

Commercial Inventory Support creation is a single confirmed write. Quantity and an optional reorder point must be finite, non-negative values rather than silently becoming zero after invalid input. Disable conflicting fields, record choices, and navigation while the request is active; prevent duplicate submissions; retain the owner's draft after failure; and show loading and create errors inside the page on every supported platform instead of relying on a native-only alert.

Commercial Inventory Support list loading, record refresh, and detail editing must be single-flight. A blank quantity or reorder point remains unknown, while every supplied value must be finite and non-negative; never silently omit an invalid detail value. Lock detail fields and refresh while saving, retain the owner's draft after failure, and show load retry, progress, save success, and load/save errors inside the page. A failed or competing refresh must not overwrite an unsaved detail draft or detach the record from its existing Commercial links.

Commercial Inventory Support detail also provides Archive Item under the B-02 method's
existing soft-archive contract. Require a named in-page confirmation against the saved
matching record, keep cancellation and failure draft-safe, and serialize archival with
reads, saves and lot/movement operations. Stock rejection and audit retention remain
server-authoritative; no quantity adjustment, hard deletion or new ledger is implied.
Identity/session/workspace/capability/route changes clear confirmation and private state
and suppress late completion feedback or navigation. Success returns to the canonical
Commercial inventory list; archived history remains read-only.

Commercial analytics must be owner-scoped and event-backed. Attribute public storefront, product, course, and live activity through a published storefront; combine it with recorded Feed events, course engagement, live RSVPs, and paid internal orders. Preserve order currency, sanitize event labels and grow interests, and never infer a view, click, conversion, RSVP, order, or revenue value from another event. Keep one level-one Commercial Analytics page heading and expose each metrics, breakdown, and guidance section as a level-two heading.

Commercial Forum participation uses the shared discussion engine and a server-verified brand identity. Preserve links to products, courses, lessons, lives, storefronts, evidence runs, tasks, and alerts, but keep promotional outreach in Feed campaigns.

Canonical Forum post previews must provide an accessible collapsed comments control that lazy-loads replies and a compact reply composer directly below the selected post. Keep the dedicated discussion URL available inside the expanded panel for direct links, media replies, moderation, grow-log, task, and other advanced context, and reuse the same inline-discussion component on canonical signed-in Forum preview surfaces. Never require a page transition merely to read or write an ordinary text reply.

The canonical Forum Directory must support both group discovery and group creation. Group creation requires a name and description, accepts reviewed topic labels, makes public-versus-private discoverability an explicit named choice, and reports success or API failure in context; do not strand creation in a legacy compatibility screen.

Product Q&A, course discussion, and live Q&A are Forum categories attached to their source records. They support questions and threaded help; campaign creative, offers, and reach belong in Feed/Campaigns.

Forum replies, mentions, and unanswered product/course/live questions create source-linked in-app alerts. Thread or comment task creation must preserve exact Forum and commercial-object context. Forum AI may suggest titles, categories, tags, summaries, and tasks, but must label its provider/fallback and require review before writes.

Reported commercial Forum content enters the shared moderation queue with an evidence snapshot. Repeated reports from the same account for the same post are idempotent and cannot increase an automatic hold threshold. Only authorized platform moderators may hide, restore, soft-remove, lock, pin, or move a thread; these actions must retain actor, reason, timestamps, category changes, and an immutable platform audit event.

Signed-in reports for Forum posts and replies, Feed campaigns, storefront products, courses, videos and video comments, live sessions and live-chat messages, and user accounts must verify the target and be stored before notification. Preserve a bounded evidence snapshot, aggregate repeat reports into the active case, create an in-app administrator notification, and then attempt email. The administrator email links to both the exact same-origin content route and its focused moderation case; email delivery is not the source of truth and a provider failure must not erase the report or case.

Administrator review must provide audited leave-and-close, hide, restore, and soft-remove outcomes for supported content. Cannabis correction is reversible: an administrator may mark content cannabis-restricted or clear that label, but the action must use the same viewer age/content-control gates as author or automated labeling. Danger, exploitation, trafficking, or a valid authority request enters a preservation-first legal workflow. Preserve the exact case and scope, verify requester identity and authority, require legal review and minimization before disclosure, and record any eventual disclosure separately; never treat a moderation button as automatic transmission to law enforcement. Tell reporters to contact local emergency services when someone is in immediate danger because an app report is not emergency dispatch.

Hidden and soft-removed Forum posts must be removed from every shared feed projection. Restore may recreate a projection only through the post's existing visibility rules. A locked thread rejects both legacy and structured reply writes with a clear locked-discussion response. Soft removal preserves the post, evidence snapshot, action history, and audit records for review and reversal; hard deletion is not the routine moderation workflow.

Commercial is Pro grow workflow plus brand/storefront, products/lines, formulas/batches/lots, trials, inventory, courses, lives, campaigns, forum presence, orders and analytics. Commercial users still have grows: product, soil, nutrient, genetics, demo or education trials.

Commercial content ownership is a server-verified entitlement boundary, not a client-menu
choice. Storefront, product/catalog import, campaign, Live, seller-order, and Commercial Feed
authoring require the authenticated account to be a platform administrator operating only its
own Commercial workspace, an active or trialing Creator, or an active or trialing Commercial or
Facility subscriber. Personal Free and Pro accounts may use intentionally public storefront,
catalog, checkout, and Feed projections and may react to public Feed posts while signed in, but
they may not create or manage Commercial owner records through direct API calls. Creator content
access does not grant B-02 inventory mutation, regulated-commerce evidence, or transaction
authority; those retain their stricter plan, workspace, role, policy, and audit gates.

The Commercial AI hub must keep crop-neutral Plant/Crop Identification, Plant Diagnosis,
IPM Scout, environment review, mix builders, and Commercial-scoped Saved AI Runs reachable
inside Commercial. Shared tool screens must use Commercial-local entry routes, retain the
authenticated Commercial scope and credits, save into Commercial run history, and return to
Commercial Tools. A Discover or public Nature entry must not force an eligible Commercial
user into Personal merely to identify a plant.

Commercial Harvest Readiness may run as a Commercial-workspace review without attaching a grow when structured account context or prior eligible Commercial workflow evidence establishes cannabis/hemp eligibility. Evidence, receipts, saved runs, and credits remain owner scoped. Selecting an authorized Commercial grow is optional and enables grow history and linked actions; standalone reviews must not invent or perform grow-linked writes.

When one authenticated account is entitled to multiple workspaces, an explicit supported workspace preference controls routing and presentation even when the billing plan has another primary mode. Determine eligibility from the same effective active-plan capabilities used by the workspace selector; an active Facility plan that exposes Commercial capabilities must be allowed to enter Commercial. Reject unsupported or inactive-plan preferences, but do not silently force an eligible Facility account back to Facility after it deliberately selects Commercial or Personal. Treat a preference change as entitlement state that must be reapplied even when the server account response is otherwise unchanged, before any restricted workspace route decides whether to redirect.

After sign-in, an account with more than one eligible workspace must receive an explicit workspace choice before entering a workspace. The choice must distinguish the human's individual Personal account from Commercial and shared Facility workspaces, use the same effective entitlements as later switching, and allow the already-current preference to continue into its workspace. Single-workspace accounts may continue directly. Keep a persistent Switch Workspace action available after entry.

A platform administrator is a protected governance role rather than a fourth workspace mode. Keep a prominent, role-gated Platform Administration destination in the workspace chooser and in every Personal or Commercial workspace the administrator can enter, so entering an operating workspace never strands the administrator away from security, moderation, account, legal-request, and audit tools. Ordinary accounts must never receive that destination, and the `/admin` authorization boundary remains authoritative.

When a platform administrator explicitly selects Commercial, the administrator may operate only the administrator account's own Commercial workspace. Apply that same server-verified owner boundary to Commercial evidence, Video Library, AI evidence review, Saved Runs, and Harvest Readiness even when the administrator's billing plan is Personal or Free. This exception never grants another account's Commercial records, Facility membership or credits, another subscriber's billing controls, publication, or regulated-transaction authority; every client-supplied workspace identifier must still resolve to the authenticated administrator account.

Paid-plan offers must use the authenticated account's plan-specific trial eligibility rather than generic promotional language. Each account may receive at most one 30-day trial for each paid plan: Pro, Commercial, and Facility. Consuming one plan's trial does not consume either of the other plan trials; a legacy account with only `trialUsed: true` is treated as having consumed Pro only. When the selected plan's trial is available, state its duration, payment-method requirement, and when paid billing begins. If that plan's trial has already been used or trials are disabled, state that checkout will bill the displayed price when completed and require a second explicit, price-labeled confirmation before opening Stripe. Persist the selected plan's trial use from both checkout-completion and subscription-lifecycle webhooks. A successful return must refresh the account session and visibly confirm completion; a canceled return must visibly confirm that the checkout submitted no new payment.

Personal and Commercial recurring-plan cancellation stops renewal at the provider's current period end; it does not revoke the authenticated subscriber's paid access immediately. Keep active or trialing entitlement through the recorded `currentPeriodEnd`, expose the scheduled-cancellation and paid-through state in billing UI, and remove repeat cancellation controls after confirmation. A platform Admin identity is not a substitute for the authenticated billing owner and cannot target another subscriber through the cancellation request.

Gifted paid-plan checkouts must explicitly collect the recipient email and intended gift term before Stripe opens. They may include a handoff or claim link in the checkout payload, but they must not claim recipient delivery as complete until the backend mail path is actually configured and confirmed. The payer must still see the plan, term, and recipient clearly before payment, and canceled gift checkout returns must visibly confirm that no new payment was submitted.

`/account/workspace` and `/account/mode` are production direct-entry and hard-reload routes. The production export and hosting fallback must serve the application for both routes instead of returning an HTTP 404.

Public commercial-course discovery may expose a course only when both the course and its owning storefront are published and the source visibility is public. Return an explicit preview with storefront identity, public summary, module/lesson outlines and counts, never raw learning bodies, assessments, tasks, document/video URLs or authoring fields, even for a free course. Resolve linked product IDs to published, non-hidden products with the same storefront and owner; withhold unresolved operational links. Reuse the existing source-visibility mapping: private/Facility-only is unavailable, and unlisted retains metadata-only direct share eligibility but not discovery. Do not expose owner IDs, commercial account IDs, drafts or private workspace records, backfill a canonical course from a GET, or change learner grants. Reserve route words such as `public` before dynamic record-ID handlers, validate database IDs before querying, and forward route failures through the application error boundary instead of allowing a malformed public request to terminate the API. Metadata-only sharing is not proof that an unlisted storefront landing page can load its course; that direct-reader dependency needs separate acceptance before release.

Saved Storefront course links use a distinct exact-ID metadata GET; unlisted courses
remain excluded from discovery. Reuse published store/source ownership, visibility
and safe-preview/product-link resolution; no raw record or learner grant is returned.
The page validates the returned course/store identity and suppresses stale reads,
failed direct-reader fallback and automatic checkout. Public title aliases retain
directory-only lookup. R09-04V has 10 isolated API and 20 mocked UI/transport checks
passing locally; release and browser/native/payment acceptance remain open.

Every public Commercial projection, including storefront directories and detail, Feed, related records, and product checkout, must exclude records in `testing` status and records explicitly marked as test-only, QA-only, synthetic, or namespaced QA seed data. Authenticated owners may still review their own testing records inside owner-scoped Commercial workflows; owner access does not publish those records for another account or an anonymous visitor.

Commercial storefront preview links require the saved real public slug. When no slug exists, show setup guidance and a disabled preview action; never send an owner to a placeholder such as `/store/your-brand`.

The Commercial storefront workspace must use one level-one page heading and explicit level-two headings for setup, launch, product lines, courses, settings, discovery, lives, campaigns, product creation, and saved products. Storefront loading is single-flight, while storefront saves, quick-product creation, and setup-task creation are mutually exclusive confirmed writes. Lock conflicting fields and controls while an action is active; retain storefront and product drafts after failure; and expose load retry, progress, success, upload/location errors, and write failures inside the page. Validate coordinate ranges, two-letter dispensary states, support email, HTTPS public handoffs, and non-negative product prices rather than silently omitting invalid values. An incomplete quick product may be retained as a draft but must not be published until its public card and checkout or dispensary handoff are ready.

An ordinary nonregulated, non-purchase-interest storefront product may configure GrowPath checkout with a positive saved amount; the existing backend creates the one-time Stripe line item from that amount. Quick creation, catalog publication, and product-detail publication must use the same amount rule rather than require a copied Stripe Product/Price ID or an invented external link. A published eligible product may expose the normal checkout action from that saved amount; a draft, explicit checkout denial, dispensary, regulated record, or purchase-interest state must not acquire a price-only public checkout action. A configured price is not proof of seller, payment, inventory, or fulfillment readiness: every actual checkout still enforces those server boundaries. Dispensary handoffs, regulated products, and purchase-interest restrictions are unchanged.

Commercial Storefront product creation must present readable, owner-scoped Product Line and
B-02 Inventory choices as the normal linking workflow. Stripe identifiers and direct
Product Line, Inventory, recipe, batch, evidence-run, and course IDs remain available only
inside an explicitly opened advanced section with guidance not to guess technical IDs. An
empty named-choice list is a truthful optional-link state, not a reason to force an ordinary
owner to paste database identifiers.

The owner Storefront shows only active owner-manageable Products. Archived, deleted, removed, cancelled, and hidden records remain audit history and must not be counted as storefront-ready inventory or rendered as draft cards. If an exact Product detail is missing or unavailable, show a truthful read-only unavailable state with safe list and Storefront actions; never render a generic editable product shell after a not-found response.

The Commercial Products owner workspace must provide an image-first visual catalog review for every active saved Product, including its exact saved artwork, candidate price or unknown-price state, publication state, description, missing setup, and owner actions. Normalize legacy first-party upload URLs to the configured API media host before rendering. Draft/private Products remain owner-only: do not expose a public-detail or campaign action until the Product is explicitly published. Concept-only artwork may use a separate not-for-sale Product Trial. An eligible published Product may instead enter the reusable product purchase-interest mode described below; both paths prohibit inventory, reservation, order, checkout, payment, shipping promise, or production commitment while the trial is open.

Product publication uses named lifecycle actions rather than a typed status value. Saving details preserves current visibility. `Save and Publish` must save the current owner form and validate every required public field in the same single-flight operation; unpublishing requires a separate in-page confirmation and preserves the Product record and setup. The owner catalog may publish all fully configured drafts in one confirmed action, but must leave incomplete drafts unchanged and report partial progress if a later write fails. A published Product page must render the exact saved image and expose the canonical GrowPath URL through the system share sheet, copy-link action, complete copy-post fallback, Facebook, and the other supported social targets. Crawler-driven social targets must receive a server-rendered preview for that exact published, non-hidden Product containing its saved image, name, price, description, storefront identity, and canonical Product URL; legacy first-party `/uploads/` image URLs must resolve through the public API media host so external crawlers can fetch them. The preview URL must carry a deterministic version derived from the saved Product revision and image so an edited Product cannot silently reuse a stale external preview cache. `og:url` uses that versioned preview identity, while the document canonical remains the exact public Product destination. A normal browser opening that preview redirects to that Product page. Opening a social composer is a handoff, not proof that the external post was created or that the platform retained the preview.

Commercial Orders and Analytics must distinguish loading, failed requests, truthful zero activity, and retained previously loaded data. Orders loading and fulfillment writes are single-flight and mutually exclusive; lock every competing fulfillment control while a write is active, show progress and in-page results, retain the current order list after a failed write or refresh, and require a separate confirmation before canceling an order. Analytics must not render a failed initial request as a valid zero snapshot, must retain the last successful event-backed snapshot when refresh fails, and must prevent duplicate refreshes. Internal order counts and revenue require recorded GrowPath checkout state; external handoffs remain views, clicks, inquiries, or leads rather than orders.

A fulfillment reply must confirm the same order and the requested status. When the reply is missing, incomplete or inconsistent, keep the order visible and label its status unconfirmed. Withhold the affected controls and fulfillment count until a fresh order read confirms the status. Checking must only read orders. Keep the confirmation step for any later cancellation. Preserve payment history, refunds, inventory and payout state.

The web Storefront Offers directory must open the same purchase-aware detail as native navigation. Preserve the exact offer identity in a reloadable URL and a safe return to the directory. Server-verified purchase state controls download and existing refund/payment-support actions; merely opening a detail or a Checkout return must never create another payment. Reuse the existing detail and review controls in the active Day/Night palette rather than a parallel checkout-only view. This navigation contract does not publish drafts or change seller eligibility, refund policy, or delivery authorization.

Paid Storefront Offer delivery requires a private, active file asset owned by the offer author, not a permanent public upload or external file URL. Publication and new Checkout must fail closed when that delivery prerequisite is missing. Every protected byte request must authenticate the current account and recheck the exact published offer, active asset ownership and current purchase entitlement; an earlier successful checkout, copied URL or download authorization is not a substitute. Partial refunds preserve the existing purchase entitlement, while full refunds and the existing dispute rules govern further downloads without changing unrelated purchases, subscriptions or fulfillment. A file already downloaded to a buyer's device cannot be recalled.

Use the existing private storage and quota infrastructure for offer files. Public projections must not expose a private storage path or source URL, and browser delivery must use authenticated bytes rather than a bearer token in a link. Keep legacy free external-file offers compatible, but never describe a previously public paid file as private merely because its link is now wrapped. Shared legacy course/media files require an exact reference review before any migration or removal; this offer-delivery correction must not move or delete them. Validate bounded supported file types and serve attachments with private no-store and no-sniff headers; file-type validation is not malware scanning. A missing or unavailable offer must not retain an enabled Purchase or Download action.

Storefront setup must obtain Stripe connection readiness from the canonical, provider-verified seller status used by Account Billing. Copied account/customer identifiers or legacy status strings are not proof of readiness. A failed or pending verification must remain explicitly unverified/checking without breaking the saved storefront form; refresh must recheck the current account and discard a previous account's late response. This checklist never replaces server checkout gates or enables dispensary transactions.

Storefront Offers authoring must be reachable through the existing Commercial workspace without adding a new top-level navigation tab. Reuse the existing owner offer screen and active theme. Creation saves a private draft; publication and unpublication are separate, explicit, single-flight owner-reviewed actions against the saved offer, with retained failed drafts and truthful persisted status. Publishing does not create a checkout or certify seller payout readiness. Item-level aggregate sales counts and revenue must not be labeled as individual settled sales, bank payouts, or transaction history.

Buyer payment history must remain visible after a full refund. The original payment and cumulative refund amounts are retained as read-only support history when no further buyer review action is supported. Partial refunds retain the existing supported review controls; a fully refunded record must not submit another refund or unsupported issue request. Showing refund history does not restore paid download access, change a subscription, mark an order fulfilled, or cancel physical fulfillment.

Commercial Orders must not call gross refunded or unpaid order value revenue. Its net-sales summary uses only recorded settled payment amounts less cumulative recorded refunds, grouped by actual currency and explicitly before provider/platform fees. Missing or invalid financial evidence stays unknown; never add unlike currencies or infer a bank payout. Refund totals do not change the stored fulfillment state.

A Commercial business may hold multiple composable regulated roles, including nursery, cultivator, breeder or seed bank, distributor, dispensary, and retailer. Roles describe the business; they do not grant a transaction capability. Store current authorization evidence separately by jurisdiction, role, license or registration type, identifier, issuer, effective date, expiry date, verification state, and review record. Never collapse a multi-role business into one storefront type or treat a Commercial or Facility plan as proof that sales are lawful.

A published regulated business must provide a truthful public identity and valid `https` website before an external handoff. Location-based discovery requires an applicable public service area or valid public coordinates and must remain outside default horticulture discovery until the visitor deliberately enters regulated discovery. Public inventory must be linked to a published product, identify the regulated product class, and report availability from a stored inventory record rather than inference. Profile, website, and informational inventory publication remain distinct from transaction authority.

Evaluate regulated commerce through a versioned policy decision for the exact seller, authorization, product class, origin jurisdiction, destination jurisdiction, buyer eligibility, fulfillment method, and requested capability. Capabilities progress independently through catalog display, external product handoff, inquiry, reservation, GrowPath checkout, payment, pickup, delivery, domestic shipping, export, and import. Default deny a requested transaction capability when evidence is missing, expired, conflicting, unsupported, or outside the reviewed policy version; preserve the lawful public profile and informational inventory when permitted. Record the policy version, reasons, evidence references, reviewer or automated rule, and decision time so a later legal change can be re-evaluated without silently rewriting history.

Regulated-commerce evidence belongs to a concrete Commercial storefront identity. When no storefront exists, treat the response as an unmet setup prerequisite: explain that no legal review or capability decision occurred and link the owner directly to Storefront setup. Do not expose a raw transport code, imply that authorization was denied, or render authorization-entry controls without the storefront boundary.

United States federal legalization may remove one federal barrier but must not bypass state, Tribal, territorial, local, destination, carrier, payment-provider, tax, marketplace, or app-store requirements. International routes require supported origin/export and destination/import rules for the exact product, including seed classification where applicable. Warnings, age gates, and seller attestations are supporting controls, not substitutes for legality. Until a market-specific capability is reviewed and implemented end to end, keep that capability unavailable rather than simulating checkout, payment, reservation, delivery, shipping, export, import, or completed fulfillment.

Shared catalog composition must not overlay a parallel Commercial preview onto the
same-ID learner or owned course response. Keep one complete record: owned authoring
view first when available, otherwise the shared learner DTO, otherwise the standalone
Commercial preview. Preserve the shared unavailable-price decision and learner
destination, owner draft/management state, and Commercial-only storefront links.
Partial-source failures retain existing warnings/retry; no new access or payment
authority is inferred. R09-04W has 15 targeted mocked checks passing locally on their
first run; content/version, checkout and hosted acceptance remain open.

Dormant course-gift review also re-reads the exact bound Commercial source before
and after seller preflight. Require published public/unlisted status, unchanged
ownership/identity and a positive safe amount equal to the gift intent, using the
existing source mapper. Bind normalized source sale facts into the buyer's existing
review fingerprint; never substitute a conflicting price or infer seller consent.
R09-04X has 24 new passing in-memory/mock checks. R09-04Y now implements a source
write fence inside the existing low-level gift reservation/creation transactions,
reusing the sale-field rules and bounded retry. Increment only the internal version,
not authored data/public updatedAt; roll back with receipt/lease writes on failure.
All 26 owner-approved new isolated transaction/recovery checks pass on the first
run (37.127s), including competing source edits, rollback, same-attempt recovery and
affected native/already-paid paths. Synthetic loopback data and mocked provider only;
account/I/O guards and owned cleanup pass, zero mongod, no completed-check rerun.
Complete content-version agreement and ordinary
purchase consistency remain open; current source terms must not erase paid
reconciliation/refund obligations. This does not enable gifting or change plans/credits.

Ordinary paid-course checkout now has a separate R09-04Z read-only source prerequisite:
capture exact source/mirror identity, owner, publication, visibility and matching safe
amount before seller preflight, then re-read both before the existing checkout engine.
Use the existing projection mappers; stale or changed sale facts reject, not auto-repair.
The 28 approved new synthetic/mock checks pass first run (2.965s), including focused
native/Facility handoffs and account/I/O guards. This is not real database/HTTP/provider
or hosted acceptance. The snapshot is private and in-request only, not buyer consent
or a full authored-content revision. At 04Z, edits after the last read, ordinary
transaction fencing and full content agreement remained gaps; 05C below adds local evidence.
Existing paid records/refunds/grants stay independent; no live gifting or release.

R09-05A shares the writer's existing authored-content mapper with a new internal
source/mirror comparison. Schema-normalized course presentation, ordered lessons,
media, documents, live-session details and linked records must agree; private output
contains only a versioned fingerprint, not bodies or URLs. Exclude learner progress,
discussion, counts, revenue and internal versions. No record repair or historical
archive is implied. All 24 new checks plus three directly affected mapper regressions
pass first run (27/27, 1.08s), four unrelated legacy cases excluded, no database/network.
R09-05B now connects this comparator to dormant gift review/reservation/creation,
using shared complete Course fields and a bounded private selection of mapped source
inputs. Bind its digest into the existing review fingerprint without changing receipt
schema or exposing authored bodies/URLs. Changed content rejects new acquisition;
old Commercial receipts remain retained, not backfilled. Native review hashes and
paid reconciliation/refund/grant paths stay separate. All 29 new and two directly
affected reader checks pass first run (31/31, 48.781s), 22 unrelated cases excluded.
Synthetic loopback data/mocked payments only; account/I/O and owned cleanup pass.
No 05A rerun, test repair or real provider call. Ordinary acquisition is separately
addressed by 05C below; claims/learner reads, issued-session cancellation and provider/
hosted/native gates remain outside 05B. No gift activation, plan/credit change or release.

R09-05C extends the ordinary paid-course guard with the same private content comparison
and shared bounded field selections. Its trusted server-only hook reuses the existing
reservation/creation engine inside bounded transactions, re-reading source/mirror and
fencing both internal versions without authored-content or public-timestamp changes.
Reservation/lease writes share the session and roll back with failed fences; competing
edits retry. Recheck before provider creation and cached-session return, then bind any
issued open session before the final recheck. Withhold a stale redirect without losing
the session/attempt. Completed responses still bind for paid reconciliation; current
sale terms never erase existing money, refunds or access history. No provider call
inside transaction retry, no request-supplied guard and no private content in parameters.
32 new + three directly affected reader/route checks pass first run (35/35, 29.139s),
49 unrelated excluded, with synthetic loopback MongoDB/mocked payments and owned cleanup.
No test repair or broad completed-suite rerun. Per-request snapshot only, not persisted
buyer content-version consent or an archive; a fresh request reads current content.
Existing monetary/session fingerprints and unguarded native-course, Storefront-product
and downloadable-Offer paths remain. Not remote atomicity, session cancellation, real
HTTP/provider/browser/hosted acceptance or full gifting completion. Live gifting OFF,
plans/credits unchanged; no schema/index change, deployment or activation.

R09-05D implements a separate dormant, explicitly authorized gift-session expiry
primitive. Resolve the exact stored owned gift/attempt/Session with matching test-provider
fingerprint; never accept a Session or authority proof from request input. Retrieve and
validate provider truth, recheck authority/local paid state, expire only an open/unpaid
Session, and retrieve again even after an uncertain response. Only verified expired/
unpaid evidence closes its reservation early through the existing state machine; retain
the original deadline, receipt and gift. Completed/paid/pending payment remains with
webhook reconciliation, never refund or grant from this response. Stable same-session
retry, bounded provider calls outside transactions, private DTOs and safe errors apply.
No other-kind/timer bypass, automatic course-edit/consent-withdrawal trigger, scheduler,
ambiguous unbound-attempt recovery or ordinary checkout cancellation is enabled.
Owner-approved 41 new + one affected expiry check pass first run:42/42,65.529s;49 unrelated
excluded. Synthetic loopback DBs/mocked payments only; account/I/O/owned cleanup pass,
zero mongod and unchanged hashes. No repair or completed-suite rerun. Separate checkout-time
composition below has separate 38/38 local evidence; 05F writer hooks below have separate
41/41 local evidence. Scheduling and actual provider/
hosted/browser/native evidence remain separate.
Live gifting OFF; plans/credits unchanged, not deployed.

R09-05E implements checkout-time withdrawal using the existing reviewed-checkout and
05D expiry engines. Re-prove changed/unavailable native or Commercial course authority
or retained explicit creator revocation in a transaction with the saved buyer receipt
and bound reservation. Missing consent/policy mismatch or read/provider/readiness
failure alone is not revocation. Save a private reason/time/Session-hash marker on the
gift before provider I/O; same-gift retries keep it and the original Session/key.
Restored terms cannot reopen that checkout. The marker neither confirms expiry nor
grants/refunds anything; paid accounting remains separate. Added optional local schema
field uses existing retention, no new collection/TTL/index or hosted migration.
Owner-approved 38 NEW isolated checks PASS first run,60.744s; no repair or completed-suite
rerun. Synthetic loopback DB/mocked payments, account/I/O/owned cleanup guards pass;
zero mongod and unchanged prepared hashes/HEAD. This 05E evidence does not certify the
separate 05F writer hooks below, background processing,
ordinary checkout cancellation or provider/hosted/browser/native acceptance. Public/
live gifting OFF, plans/credits unchanged. Products, Offers, Orders and payouts stay distinct.

R09-05F adds an atomic private Course generation/pending/cursor signal to existing
authored saves/query updates, including the canonical projection in the existing
Commercial lifecycle transaction. Consent withdrawal/supersession signals in its own
existing transaction. Counters, questions, payment history and replayed revocation do
not trigger new work. Gift reservation privately binds the generation; restoring edited
content cannot revive an older checkout. Reuse 05E receipt/withdrawal proof and 05D expiry,
including after sale-policy expiration when a distinct persisted change proves authority.
The dormant per-course drain processes at most ten unpaid records, checkpoints by exact
generation/cursor CAS and preserves retries, new edits and completing payments. The separate
05G dispatcher/index work below has separate local acceptance. No worker startup, public route
or activation; raw maintenance writes and hosted query/index review remain separate gates. Owner-approved 41 NEW isolated cases PASS
first actual run,61.207s; sandbox TEMP denial preceded tests, then same command succeeded
outside sandbox. No repair/completed-suite rerun. Account/I/O/owned cleanup guards pass;
zero mongod and unchanged nine hashes/HEAD. Model/service scope only. No plan/credit change,
provider action or deployment. See the course-media method for exact limitations.

R09-05G adds a dormant indexed pending-course dispatcher around that existing engine:
five-course limit, strict fresh index-metadata readiness, explicit query hints, persisted
two-minute retry reservation, one-minute failure delay and one-second partial-page retry.
Newer authoring generations cannot be postponed by older callbacks; preserve authored
timestamps, paid accounting and separate Products/Offers/Orders/Billing-payouts. Legacy
missing retry times are discoverable without backfill. No new collection, timer/service,
startup/HTTP mount, hosted index build or activation. Owner-approved 37 NEW synthetic
loopback/mocked cases, including equivalent read-selector query-plan probes, PASS first
actual run,58.294s. Sandbox TEMP denial preceded tests; same command ran outside sandbox.
No repair/completed-suite rerun. Account/I/O/owned cleanup pass, zero mongod and unchanged
eight prepared hashes/backend HEAD. Hosted write plans/migration/topology/scale and full
app/provider acceptance remain separate. Live gifting OFF; plans/credits unchanged.
See the course-media method.

R09-05H adds a disabled-by-default lifecycle, unmounted at that slice, around the accepted gift
recovery dispatcher. Completion-based polling is single-flight; index/config failures,
retry-required results and stale heartbeat cannot advertise readiness. Stop cancels
future cycles, waits at most 7.5 seconds and retains draining until active work settles;
restart cannot overlap it or reuse stopped readiness. Operational health is not checkout
authority (activationAllowed stays false). Fixed safe diagnostics only. The existing
authoring/Commercial projection/creator-revoke writer paths were inspected and left
unchanged, not re-certified through HTTP. Owner-approved 33 NEW mock/fake-timer checks
PASS first actual run,0.843s. Sandbox TEMP denial preceded tests; same command then ran
outside sandbox. No repair/completed-check rerun. Blocked I/O and timer/env cleanup pass;
zero mongod and three unchanged prepared hashes/backend HEAD. 05I supplies separate local
DB composition evidence below; full app/provider/hosted lifecycle gates remain. No activation,
plan/credit change, release or completed-suite rerun. Products, Offers, Orders and payouts
remain distinct; see the course-media method for exact shutdown/evidence limits.

R09-05I composes the unchanged worker, dispatcher and recovery engines against an
installed temporary loopback database, actual indexes/transactions, mocked payments
and controlled worker timers. All 16 owner-approved NEW integration checks PASS first
actual run,39.684s, including transactional Commercial withdrawal and retained paid
accounting. No repair/closed-test rerun; account/I/O/timer/owned cleanup guards pass,
zero mongod and unchanged prepared hashes/HEAD. This is not authenticated authoring
HTTP, full app startup/shutdown, provider/hosted or public release evidence. No worker
mount, live gifting/expiry, plan/credit or separate Products/Offers/Orders/payout change.

R09-05J adds separate authenticated authoring HTTP evidence: actual Commercial router,
bearer/account/plan gates, transactional source/projection and later unpaid-checkout
recovery. Owner-approved23 NEW native/Commercial/consent cases PASS,53.728s; first
attempt stopped before tests/database on a fixture import, repaired only there.
Wrong owners, published edits and cross-source native edits leave authority unchanged.
Synthetic loopback HTTP/MongoDB, mocked payments and controlled worker timers only.
Account/credit/lease/I/O and owned cleanup guards pass; no runtime route/engine edit,
app startup mount or release. Full-app/browser/hosted/provider/native/policy gates
remain; live gifting/expiry OFF. Products, Offers, Orders and payouts stay distinct.

R09-05K registers that existing recovery factory in the server with literal OFF,
not an environment activation switch. DB/current-startup-generation fences block
late startup; safe `/ready` diagnostics stay separate from global API health and
acquisition permission so failed expiry cannot take paid reconciliation offline.
Drain precedes HTTP close; bounded stop precedes DB close. Unresolved/unreadable/
rejected stopping reports failure/nonzero exit, not clean termination. Owner-approved
32 NEW mocked server/ready cases PASS first run,1.278s, with blocked I/O and timer/env
cleanup guards. No repair or closed-suite rerun. App/DB/listeners/provider/process are
simulated; not unmocked boot, actual signal/crash, hosted/provider/native acceptance.
Live gifting/expiry OFF, plans/credits unchanged, no release. Products, downloadable
Offers, Orders and Billing/payouts remain distinct; see course-media for the full limits.

Signed-out course discovery stays learner-facing and published-only. Anonymous visitors may browse the public catalogs and receive sign-in or registration actions, but they must not see authoring, owned-course, invite, analytics, publish, or unpublish controls.

R09-05L separately accepts one full local application boot/restart/shutdown journey,
PASS1/1,52.197s: two real development-mode processes, actual app/worker/routes and
loopback HTTP/MongoDB, gift capabilities OFF, health available, actual handlers close
HTTP/DB and exit0. Empty data remains empty; owned cleanup complete. Fixture-only
corrections, no application changes or closed-suite reruns. Loopback/temp adapters and
IPC handler dispatch do not certify production config, OS signals, enabled recovery,
other user journeys, hosted/provider/native/policy release. No plan/credit changes;
Products, downloadable Offers, Orders and Billing/payouts remain separate.

Shared course details also withhold personal learner/payment requests and controls until authentication settles, while preserving public free previews and paid-content locks. Ordinary paid storefront-course Buy routes a signed-out shopper to sign-in before checkout or checkout-click analytics. The return is limited to an exact saved shared-course identity or persisted storefront slug and saved course identity; malformed identities fall back to plain login. Signing in never buys or enrolls automatically. Free Open, confirmed enrollment, pending/canceled recovery, existing signed-in checkout and server eligibility rules remain unchanged. Account/session and course changes invalidate old detail state and late responses rather than reusing another viewer's access hints or notes.

The Forum feed currently requires an authenticated account so participation, moderation identity, grow-interest filtering, and workspace context remain attributable. The signed-out `/forum` route must explain that boundary and provide sign-in and registration actions without calling the protected feed or presenting `Not authenticated` as a broken public page. Do not invent a public thread list or label an authorization failure as an empty Forum.

Shared Forum posting and replies follow the current individual's canonical effective plan and subscription status from `/me`, not the selected Facility subscription, raw signup plan, Admin label or previous workspace. Free/expired individuals remain read-only even inside an active Facility; eligible paid individuals retain shared Forum participation when a selected Facility is inactive. Preserve Facility operational permissions, course access, limits and server posting enforcement. Reevaluate on account, entitlement and workspace changes; unknown authority is read-only.

The shared course-detail boundary must also enforce publication. A direct `/api/courses/:id` request may show an unpublished course only to its authenticated author or a platform administrator; anonymous users and other accounts receive not found. Enrollment, checkout, questions, answers, reviews, and public recommendations must resolve published courses rather than treating knowledge of a draft ID as access.

Production authentication must ignore deterministic test identity headers such as `x-test-user-id`; those headers exist only inside the automated test environment. All production owner, Commercial, payment, authoring, and private-record access requires a verified normal authentication token.

Commercial lesson video follows the shared `course-media-workflow` method. Require provider normalization, rights and availability review, an accessible text fallback, privacy-aware third-party playback, and a provider link before publishing; do not equate provider viewing with GrowPath lesson progress.

Commercial course lifecycle is server-enforced. Creation always produces a private draft even if a client supplies lifecycle fields. Before publish, save the current owner draft and require a title, category, description, grow interest, at least one lesson, all lesson-media readiness fields, and—for paid access—a positive price plus provider-verified seller payout readiness. A thumbnail and banner remain optional presentation media and cannot block publication. The author never types Stripe Product or Price IDs for a course: Checkout creates an immutable one-time line item from the saved course amount and the server-verified seller destination. Generic course and lesson mutations must reject a published course. The owner must explicitly unpublish it before editing; this returns the course to draft without deleting lessons or payment history. Course access, category, lesson type, and lifecycle actions use named constrained controls rather than typed state codes.

The Commercial course authoring record and its same-identity shared Course projection form one transactional lifecycle. The Commercial record remains the authoring source; the Course projection is the learner, enrollment, checkout, refund, and payout surface. Generic Course-authoring routes must not mutate the projection, and a guarded migration must reject identity collisions or paid courses whose seller readiness cannot be provider-verified before it writes. Preserve all structured grow-interest tags, and derive cannabis restriction only from explicit flags or exact structured crop, interest, tag, or content-label values rather than free-text inference.

Commercial course cleanup is a soft archive, not an ordinary hard delete. Only an owner-scoped private draft may be archived; a published course must first use the explicit unpublish lifecycle. Archive removes the course from active owner and public lists while retaining its record and linked history for audit. The interface requires a separate confirmation, explains that reusable Video Library media is not deleted, and returns the owner to the active course list after success.

An unavailable or unconfigured third-party integration status must appear as clear setup guidance. Do not expose raw transport codes such as `NOT_FOUND` as workflow content, and do not describe Twitch, EventSub, Stripe, email, or another integration as connected without verified configuration state. Commercial Live authoring treats EventSub status as connection-derived, read-only state; an author cannot type a connected status. Live visibility uses a named single-choice group with readable labels and an exposed checked state.

Seller payout setup opens only server-returned HTTPS links on the exact `connect.stripe.com` or `accounts.stripe.com` host, without URL credentials or a non-default port. Preserve the complete link, including an Accounts v2 fragment, and keep setup pending until provider-verified readiness; opening or returning from onboarding is not proof of payout readiness. Stripe's [Accounts v2 Account Link reference](https://docs.stripe.com/api/v2/core/account-links/create), reviewed September 10, 2026, supplies the hosted-link contract, not proof that a particular seller has completed verification.

First-time seller setup requires an explicit country choice; never infer it from locale, IP, currency or a platform default. Show readable country names in the existing themed card, leave the initial choice blank, and distinguish a valid country code from Stripe eligibility. The backend validates the choice and supplies `identity.country` when creating the recipient account. Retrying an unresolved creation preserves its original country and per-user idempotency key; do not create a second account by changing country or retrying beyond the provider's recovery window. Existing linked sellers resume their exact account without a new country selection. Country conflicts and expired or ambiguous creation attempts require review, not silent reset. Stripe [API v2 idempotency](https://docs.stripe.com/api-v2-overview#idempotency), reviewed September 10, provides a 30-day replay boundary; it is distinct from API v1's behavior.

Commercial Live authoring must load readable, owner-authorized Course, Product, Feed campaign
and accessible Forum-thread choices for related records. Empty lists provide direct creation
or review paths. Direct record-ID entry remains available only behind an explicitly opened
advanced control and must never be the ordinary scheduling workflow.

The Soil & Nutrient Batch Planner is a Commercial production tool. Surface its cost, bag-count, pull-sheet, labor, packaging, margin, inventory, formula, batch/lot, product, and trial workflow only inside the Commercial workspace; do not list it in Personal tools.

A batch calculation is not an inventory transaction. Save the reviewed calculation as an owner-scoped Commercial batch linked to its ToolRun, then create source-linked Commercial production tasks. Preserve missing costs, analyses, shrinkage, lots, and availability as unknown. Do not decrement inventory, assign lots, publish a product claim, or authorize batch release without a separate explicit reviewed action.

Integration auto-build is allowed only for an owned product trial or a Commercial grow explicitly identified as a trial, demo, or education space. Preserve read-only devices and streams and never create cultivation spaces from ordinary storefront, order, or campaign records.

Imported telemetry may support an explicitly linked product-trial evidence window. Course examples require review and de-identification before publication; sensor readings alone do not establish product performance, causation, or a publishable claim.

A purchase-intent concept trial is market research, not a product sale or product-performance claim. Require an owner-approved exact concept asset, a positive hypothetical candidate price, currency, a plain-language question, and the disclosure `Concept trial only — not for sale`. Record only `yes`, `maybe`, or `no` intent from an authenticated account, allow that account to revise one response, and expose only aggregate counts to the Commercial owner. The response must never create inventory, a reservation, an order, checkout, payment, shipping promise, production commitment, or launch claim. Keep catalog inventory at zero and catalog price unknown until the separate merchandise launch workflow is completed.

Reusable product purchase-interest mode is also market research, not a sale. The owner must explicitly enable it for selected published, non-hidden, nonregulated Products that have an exact approved image, a positive candidate price, and no available inventory. The owner selects a positive response target, defaulting to 25. Each authenticated account may answer `yes`, `maybe`, or `no` once and revise that answer; public surfaces show the current aggregate progress and the plain-language disclosure that no item is reserved, ordered, charged, or promised. While the mode is open, public serialization and every transaction route must suppress or reject GrowPath checkout, external purchase handoff, inventory availability, reservation, payment, and fulfillment. Reaching the target is evidence for an owner launch decision only; it must not automatically collect money, create orders, commission production, or promise delivery. Leaving purchase-interest mode and launching sales requires a separate owner-reviewed supplier, sample, landed-cost, inventory or preorder, fulfillment, refund, tax, and checkout decision.

On public storefront Product cards and Product detail, purchase-interest sign-in continuation uses only the loaded saved scalar storefront slug and saved Product identity, validated by the same strict public-product return parser as Buy. Requested route aliases, coerced values, and display-title or product-slug fallbacks are not saved identity. Missing or invalid identity falls back to plain sign-in rather than guessing a product destination. Authentication never submits an interest response automatically; the signed-in shopper must deliberately answer. Discover's catalog-result destination follows the separate saved-identity rule above; neither contract changes interest eligibility, transaction suppression, or the response API.

Do not publish a concept trial whose artwork still awaits owner approval or whose visible third-party marks still require rights review. Internal design review does not authorize public display.

Shared Discover indexes the public Commercial catalog directly. A published, non-hidden Product on a published storefront must be discoverable with its exact saved image and exact Product destination without requiring a separate Feed campaign. A Product in purchase-interest mode must keep that same canonical image and destination and expose its response control directly in Discover, the owning public storefront product card, and Product detail without exposing a buy action. An explicitly public purchase-intent concept trial may also appear with its approved concept image, not-for-sale disclosure, and owning storefront destination. Draft, hidden, testing, test-only, QA-only, synthetic, rights-blocked, or owner-unapproved records remain excluded. Feed campaigns may promote these records but are not a prerequisite for catalog discovery.

Commercial AI may recommend review-only operating procedure or checklist drafts from the
shared approved starter library. A recommendation must identify its starter version,
explain why it fits the selected records, preserve missing inputs as unknown, and require
human review before it can become a grow task. It is not a formally approved SOP and must
not imply Facility assignment, document control, version history, execution evidence,
audit status, or legal compliance. Shared starter wording must remain workspace-neutral:
do not refer to a Facility plan, Facility rating scale, Facility-approved limits,
deviations, Facility labels, or Facility roles unless the selected records explicitly
provide that context.

Connect formula â†’ verified ingredients â†’ batch/lot â†’ trial grow â†’ long-term outcome â†’ product claims/content. Keep commercial data scoped to the commercial workspace. AI may retrieve records but cannot invent analysis, lots, cost, inventory, trials or performance claims.
