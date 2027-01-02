// Curated public release notes only. Never import the private project TODO here.
export const PUBLIC_UPDATES_REVIEWED = "January 2, 2027";

export const PUBLIC_UPDATE_SECTIONS = [
  {
    id: "live",
    title: "Recent updates",
    description: "Released changes and completed checks. Each note states its scope.",
    emptyMessage: "No published releases yet.",
    entries: [
      {
        id: "assistant-plant-harvest-lab-progress",
        title: "Plant harvest answers and lab comparisons",
        date: "December 30, 2026",
        dateLabel: "Released",
        summary:
          "On the website, choose a grow in Personal Assistant and refresh its plants after recording a harvest. Ask about a plant by name to see its recorded whole-harvest weight. You can also paste a lab table and ask how a result changed between two samples. Assistant keeps “less than” limits visible and skips the exact difference when units don’t match."
      },
      {
        id: "website-personal-task-reminders",
        title: "Set an inbox reminder for a Personal task",
        date: "December 27, 2026",
        dateLabel: "Released",
        summary:
          "On the website, choose a local time for an optional reminder on a Personal task in an active grow. With task reminders enabled, it appears in Notification Center. To cancel a pending reminder, choose Edit reminder, then Cancel reminder."
      },
      {
        id: "website-facility-course-inbox-access",
        title: "Keep Personal notifications visible when Facility access expires",
        date: "December 27, 2026",
        dateLabel: "Released",
        summary:
          "On the website, when your access to a Facility workspace expires, Notification Center skips refreshing that workspace’s course events and keeps your Personal notifications visible."
      },
      {
        id: "website-personal-timeline-pdf-download",
        title: "See the saved Journal date in a Personal Timeline PDF",
        date: "December 26, 2026",
        dateLabel: "Released",
        summary:
          "On the website, your Personal Timeline PDF download waits for the complete file. If you saved a Journal entry with just a date, the PDF shows the day you chose alongside the local date and time. You can see both even when the local time falls on the previous day."
      },
      {
        id: "website-journal-text-queue",
        title: "Queue a text entry in Personal Journal",
        date: "December 26, 2026",
        dateLabel: "Released",
        summary:
          "On the website, choose Queue text entry to send a Personal Journal note when you reconnect. If you want to keep editing, choose Save text draft on this device. That draft stays in this browser until you decide to send or discard it. As of December 31, the website waits until it verifies your account before showing or sending queued notes."
      },
      {
        id: "website-personal-plant-lifecycle",
        title: "Record plant lifecycle actions in Personal Grows",
        date: "December 26, 2026",
        dateLabel: "Released",
        summary:
          "On the website, open an active plant in Personal Grows to record Manicure / partial harvest, Whole-plant harvest or Plant destruction. Manicure records material removed while the plant keeps growing. Whole-plant harvest and destruction end the plant’s active lifecycle after you confirm. Choose View history on the plant to see earlier activities, including any weights and notes you saved. Ordinary Journal entries remain separate. Verified on December 30, 2026. On the website, open Plants in a Personal grow and choose Spaces and batches. Move individual plants or a saved batch between rooms, flowerbeds, tents and other spaces in that grow. Moving one plant keeps it in the batch. Reuse the batch to move the remaining plants, then view each plant’s move history."
      },
      {
        id: "website-facility-waste-records",
        title: "Save and reopen Facility waste records",
        date: "December 26, 2026",
        dateLabel: "Released",
        summary:
          "On the website, open Compliance in your Facility and choose New waste record. Enter wet and dry weights in grams, then choose Save waste record. Use Edit record to reopen it. You need permission to write compliance records. Saving a waste record does not send a report to Metrc."
      },
      {
        id: "website-personal-local-task-dates",
        title: "Keep new Personal tasks on the day you choose",
        date: "December 26, 2026",
        dateLabel: "Released",
        summary:
          "On the website, Today and Tomorrow follow your local calendar in Personal tasks. New plans in NPK, Watering, Topdress, Timeline Planner and Run Comparison also use local dates. Your saved tasks keep their original dates."
      },
      {
        id: "website-course-access-refresh",
        title: "Refresh course access before paying again",
        date: "December 26, 2026",
        dateLabel: "Released",
        summary:
          "On the website, if payment and enrollment disagree, the course shows Payment: unconfirmed and blocks another purchase. Choose Refresh Status to check both records again. Once access is confirmed, the website reloads the course before showing the lesson."
      },
      {
        id: "website-assistant-grow-journal-fallback",
        title: "Keep Journal answers in the selected grow",
        date: "December 26, 2026",
        dateLabel: "Released",
        summary:
          "If the Personal Assistant cannot confirm a reply on the website, a Journal question can still show the latest entry loaded for the selected grow. The Assistant flags an uncertain task link and keeps your question without sending it again. Check AI usage before retrying. As of December 27, the next task also comes from the selected grow. If task or Journal records are unavailable, the Assistant says so."
      },
      {
        id: "website-facility-plant-move-review",
        title: "Open four Maryland plant CSVs from Facility Plants",
        date: "December 22, 2026",
        dateLabel: "Released",
        summary:
          "On the website, eligible owners and managers can open a plant in their primary Facility and choose a CSV for a move, tagged plant growth phase, manicure or whole-plant harvest. The corresponding form opens in Reports without filling in plant details. Enter the official details yourself and review any existing rows. Opening a form does not change the plant or file a report."
      },
      {
        id: "shared-product-link-matching",
        title: "Open the saved product from a shared link",
        date: "December 22, 2026",
        dateLabel: "Released",
        summary:
          "On the website, a shared product link opens the product with the saved ID even if another item has that value as its SKU. If an older name matches multiple products, the page shows Product not found."
      },
      {
        id: "personal-journal-history-linked-names",
        title: "See the grow name on a saved Journal entry",
        date: "December 22, 2026",
        dateLabel: "Released",
        summary:
          "On the website, open a saved entry in your Personal Journal. History Links shows the name of the linked grow. If the entry applies to the entire grow, the Plant field says “Whole grow.”"
      },
      {
        id: "website-maryland-csv-pilot",
        title: "Prepare five Maryland plant CSVs in Facility Reports",
        date: "December 20, 2026",
        dateLabel: "Released",
        summary:
          "On the website, eligible owners and managers can open Reports in their primary Facility, expand External reporting options and choose a task. Prepare a CSV for plant location, plant growth phase, immature batch growth phase, manicuring or harvest. You review the file and upload it yourself. GrowPath does not send records to Metrc. Licensed Maryland facilities can test the files in the licensee sandbox. Please leave license numbers and plant records out of feedback. In testing on the website, choose Check a Plants Location CSV to find missing fields, duplicate labels and invalid dates. Your file stays in your browser. Passing this check does not mean Metrc has accepted your file. To fix a Plants Location file, choose Correct rejected rows in the preview. For a split file, match the part number and count data rows from 1 after each header. Choose Edit only selected rows, make your changes and review the new file before downloading."
      },
      {
        id: "website-schedule-refresh-workspace",
        title: "Schedule waits for a refresh to finish",
        date: "December 20, 2026",
        dateLabel: "Released",
        summary:
          "On the website, Refresh waits until Schedule finishes loading. This keeps an earlier response from replacing newer tasks. Refresh becomes available again when loading finishes."
      },
      {
        id: "website-schedule-calendar",
        title: "Schedule keeps the date you selected",
        date: "December 20, 2026",
        dateLabel: "Released",
        summary:
          "On the website, use Previous or Next in Month view to move one month at a time. From January 31, Next opens the last day of February. Today uses your device’s date. Day, Week and Month show entries under the start date printed on each card."
      },
      {
        id: "website-personal-grows-sign-in",
        title: "Sign in again from Personal Grows",
        date: "December 20, 2026",
        dateLabel: "Released",
        summary:
          "If you open Personal Grows on the website while signed out, choose Sign in again to open the sign-in page. Try again is still available if a connection problem interrupted loading."
      },
      {
        id: "website-personal-plant-activities",
        title: "Start a grow activity in your Journal",
        date: "December 20, 2026",
        dateLabel: "Released",
        summary:
          "On the website, choose Record a grow activity in a new Personal Journal entry. Pick planting, a move, a batch or plant stage change, trimming, harvest or waste. Review the title, add your notes and select Create Log to save. Your plant and inventory records stay unchanged."
      },
      {
        id: "website-dew-point-history",
        title: "Dew Point Guard checks the full history before saving",
        date: "December 20, 2026",
        dateLabel: "Released",
        summary:
          "On the website, load the remaining readings before saving a result to your Journal or creating an inspection task. Changing rooms or dates clears the previous result. When a reading lacks a dew point, the tool calculates it from temperature and humidity."
      },
      {
        id: "website-workspace-choice",
        title: "Choose from your available workspaces",
        date: "December 20, 2026",
        dateLabel: "Released",
        summary:
          "On the website, the workspace chooser explains your available choices: Personal, Commercial and Facility when available. If Personal is your only available workspace, it opens directly."
      },
      {
        id: "website-grow-records-assistant-draft",
        title: "Review a grow before asking the Assistant",
        date: "December 17, 2026",
        dateLabel: "Released",
        summary:
          "On the website, open Grow records to add a Journal entry, review tasks or the timeline, or export a report. Choose Draft an AI grow check to open a question with that grow selected. You can edit it before choosing Send."
      },
      {
        id: "website-personal-assistant-multiline",
        title: "Keep report rows when pasting into Personal Assistant",
        date: "December 16, 2026",
        dateLabel: "Released",
        summary:
          "In the Personal Assistant on the website, paste a report with its rows intact. Press Enter for a new line, then choose Send when you’re ready."
      },
      {
        id: "website-checkout-return-billing",
        title: "Check your plan after checkout",
        date: "December 16, 2026",
        dateLabel: "Released",
        summary:
          "When you return from Stripe to Offers on the website while signed in, choose “Check my plan in Billing” to see your current plan before trying checkout again."
      },
      {
        id: "website-order-status-recovery",
        title: "Check an order after a connection problem",
        date: "December 16, 2026",
        dateLabel: "Released",
        summary:
          "If the website loses the reply to a fulfillment change, the order shows “Status unconfirmed.” Select “Check order status” to see what saved before making another change."
      },
      {
        id: "website-timeline-phone-downloads",
        title: "Read downloaded timelines on a phone",
        date: "December 16, 2026",
        dateLabel: "Released",
        summary:
          "In Timeline HTML downloads from the website, long labels wrap and photos fit inside their cards on narrow screens."
      },
      {
        id: "website-terms-company-information",
        title: "Updated company information in the Terms of Service",
        date: "December 16, 2026",
        dateLabel: "Released",
        summary:
          "The website Terms of Service identify Triple Bag Genetics, LLC as the GrowPathAI operator. The Terms list December 16, 2026 as the revision date."
      },
      {
        id: "course-media-replacement-detachment",
        title: "Replace and detach course videos reliably",
        date: "December 15, 2026",
        dateLabel: "Released",
        summary:
          "On the website, Commercial course lessons keep the selected library video after saving and reopening. Replacing a video requires a new review. Removing the video from the lesson preserves the library video and lesson text."
      },
      {
        id: "facility-external-plant-labels",
        title: "Edit external plant labels in Facility Plants",
        date: "December 15, 2026",
        dateLabel: "Released",
        summary:
          "On the website, you can save or clear an external label in Facility Plants without changing the GrowPath tag."
      },
      {
        id: "public-feedback-retry",
        title: "Retry feedback on the About page",
        date: "December 15, 2026",
        dateLabel: "Released",
        summary:
          "If feedback fails to load on the About page, you can retry in the feedback section and keep using the rest of the website."
      },
      {
        id: "public-founder-company-information",
        title: "Clearer founder and company information",
        date: "December 15, 2026",
        dateLabel: "Released",
        summary:
          "The Home and About pages now name John Collins, who goes by Jay, as the founder and identify GrowPathAI as a product of Triple Bag Genetics, LLC."
      },
      {
        id: "journal-newer-device-draft-preservation",
        title: "Keep a newer draft when opening a saved journal entry",
        date: "December 15, 2026",
        dateLabel: "Released",
        summary:
          "On the website, opening an earlier saved Personal Journal entry keeps a newer draft on the device."
      },
      {
        id: "soil-mix-calculation-follow-up",
        title: "Soil Mix calculation completion and ingredient amounts",
        date: "December 15, 2026",
        dateLabel: "Released",
        summary:
          "On the website, you can see ingredient amounts for a Soil Mix calculation and reopen the result from Saved Runs."
      },
      {
        id: "website-navigation-and-draft-controls",
        title: "Easier navigation and draft controls on the website",
        date: "December 15, 2026",
        dateLabel: "Released",
        summary:
          "On short screens, scroll past Add Plant to reach your Facility plants. The AI Assistant identifies the selected grow for assistive technology. On Updates, the focused tab stays in view as you use the keyboard. In Personal Journal, you can discard the selected text draft from this device."
      },
      {
        id: "commercial-marketing-product-lines",
        title: "Choose product lines by name in Marketing Planner",
        date: "December 15, 2026",
        dateLabel: "Released",
        summary:
          "On the website, Commercial sellers can now choose any listed product line by name, including lines beyond the first four. Saving a plan does not publish a Feed campaign. Product Lines explains how to add products to a draft collection."
      },
      {
        id: "website-discovery-community-links",
        title: "Open Nature from Home and Feed from Brand Forum",
        date: "December 15, 2026",
        dateLabel: "Released",
        summary:
          "On the website, select a marker on the Personal Home globe to open Nature and browse published observations. In Commercial Brand Forum / Q&A, Open Feed takes you to Feed / Campaigns without creating a campaign."
      },
      {
        id: "product-label-clearing",
        title: "Keep cleared product-label fields empty",
        date: "December 12, 2026",
        dateLabel: "Released",
        summary:
          "In the website’s Commercial product editor, cleared label details stay blank after you save and reopen the product. The product’s title, price and SKU stay as saved."
      },
      {
        id: "timeline-calendar-date-exports",
        title: "Keep saved calendar dates in timeline exports",
        date: "December 12, 2026",
        dateLabel: "Released",
        summary:
          "Timeline HTML downloads on the website now preserve saved calendar dates. A date saved as September 1 stays September 1 in the exported timeline."
      },
      {
        id: "tissue-culture-owned-genetics",
        title: "Link Tissue Culture records to your genetics library",
        date: "December 12, 2026",
        dateLabel: "Released",
        summary:
          "Tissue Culture records on the website now keep a selected genetics entry from your own library when saved and reopened. Your typed source-line reference stays separate."
      },
      {
        id: "nutrient-mix-kitchen-measures",
        title: "Nutrient recipe weights and kitchen measures",
        date: "December 6, 2026",
        dateLabel: "Released",
        summary:
          "On the website, Nutrient Mix Builder supports pound-based dry batches, including two-pound mixes, with ingredient weights and approximate cup and spoon measures where density is available. Results label estimated densities and compare rounded kitchen measures with weighed totals. Copy the recipe or reopen a saved calculation to review its amounts."
      },
      {
        id: "commercial-lesson-video-removal",
        title: "Removed Commercial lesson videos stay removed",
        date: "December 6, 2026",
        dateLabel: "Released",
        summary:
          "When you remove a video from a Commercial course lesson and save, the video and its availability note stay cleared when you reopen the draft. Your lesson text stays intact."
      },
      {
        id: "genetics-catalogs-cross-planning",
        title: "Search your seed library and plan crosses",
        date: "December 3, 2026",
        dateLabel: "Released",
        summary:
          "Personal Tools on the website has separate Plant Genetics and Cannabis Genetics catalogs. Search your saved seed library to choose parents, save proposed pairings, and record completed crosses separately. Crosses shows totals and lets you search by title or parent and switch between List and Flowchart views. Flowcharts and their text descriptions show linked offspring when available. In Cannabis Genetics, Future plans keeps pairings with unresolved parents separate from linked proposals and the seed library."
      },
      {
        id: "assistant-feeding-schedule-review",
        title: "Review and save a feeding plan from Assistant",
        date: "December 2, 2026",
        dateLabel: "Released",
        summary:
          "In Personal Assistant on the website, open a text feeding-schedule reply in the Feeding Schedule planner. Review the details, edit dates, and optionally choose a plant before saving a planning note or a review task. Flowering estimates are labeled, and unknown feeding dates can stay blank. Your draft stays available if a save can’t be confirmed."
      },
      {
        id: "assistant-soil-water-lab-reports",
        title: "Clearer soil and irrigation-water lab reports",
        date: "November 24, 2026",
        dateLabel: "Released",
        summary:
          "Paste readings or attach a photo of a soil or irrigation-water lab report in Personal Assistant. The Assistant keeps values and units with their report sections and explains when readings cannot be compared. If a number or note you ask about is cut off, it tells you what it can read and asks for a clearer photo of the missing parts."
      },
      {
        id: "private-course-draft-files",
        title: "Draft lesson files require authorized access",
        date: "November 21, 2026",
        dateLabel: "Released",
        summary:
          "Course authors can open their draft lesson files after signing in. Signed-out visitors cannot open protected draft files from a direct link. This applies to new lesson uploads and older files tracked as course media."
      },
      {
        id: "private-field-study-and-saved-run-locations",
        title: "Private locations in Field Studies and Facility Saved Runs",
        date: "November 20, 2026",
        dateLabel: "Released",
        summary:
          "In shared Field Studies, private device coordinates on an observation are visible to the member who captured them. In Facility Plant ID Saved Runs, only the member who saved a private location can see it."
      },
      {
        id: "admin-passkey-protection",
        title: "Two-admin evidence export and account restoration verified",
        date: "November 20, 2026",
        dateLabel: "Status confirmed",
        summary:
          "In a live check with a test account, one administrator approved an export and a second saved a local JSON file limited to account identity. The request was closed, the hold was released and the restored test account was confirmed active."
      },
      {
        id: "website-grower-start-and-facility-hardware",
        title: "A clearer starting point and Facility hardware information",
        date: "November 17, 2026",
        dateLabel: "Released",
        summary:
          "Home highlights Personal growers with Start here. Facility pages distinguish read-only Pulse telemetry, AC Infinity history imports and local CSV previews, and explain the provider setup and runtime verification needed for ZENTRA and UbiBot. " +
          "On December 27, the Facility Integrations page added separate read-only setup choices for UbiBot and METER / ZENTRA alongside Pulse. Saving a TrolMaster key alone does not confirm device access. Check the device, grow and reading time before relying on imported data. " +
          "On the website, review how devices map to rooms and zones in your selected grow. If the mapping changes or no longer matches that grow, you must review it again before creating or updating grow spaces. In Facility Integrations, owners and managers can check the first saved reading from the latest successful Pulse, UbiBot or ZENTRA import for the selected grow. Compare the time and values with your device. Check any missing units with the provider. " +
          "In testing on the website, Facility Integrations previews up to three readings from a normalized Bluelab / Edenic or Grodan GroSens CSV for one probe. The file stays in your browser. This preview does not save readings or connect to a device. Original vendor exports still need testing." +
          " In testing on the website, Personal growers need to choose a grow in Data Integrations before they can preview Growlink controllers or create a read-only Growlink source. In Dew Point Guard, choose Telemetry Source to see the Pulse API key field. Create Pulse Source is disabled when no device is selected."
      },
      {
        id: "mobile-grow-tools-and-run-comparison",
        title: "Retry recent runs and compare grows on the mobile website",
        date: "November 15, 2026",
        dateLabel: "Released",
        summary:
          "In Grow Tools, tap Retry if recent tool runs fail to load. Once the list returns, tap View result to reopen a saved run for that grow. " +
          "In Run Comparison, Retry reloads the saved grow list while keeping your draft and reference grow. " +
          "In Safari on iPhone, VoiceOver announces which grows are selected and which grow is the reference."
      },
      {
        id: "mobile-plan-review-and-grow-setup",
        title: "Plan review and grow setup on the mobile website",
        date: "November 14, 2026",
        dateLabel: "Released",
        summary:
          "If plan prices or subscription status fail to load, tap Retry on plan review or in Profile → Upgrade Plans. Your billing interval stays selected. From Upgrade Plans, tap Choose or create a Facility to reach workspace billing, where the owner chooses Monthly or Yearly. If New Grow saves your grow but can’t confirm the photo update, you can still open the Grow Dashboard to check your photos."
      },
      {
        id: "mobile-grow-plans-and-automation",
        title: "Compare plans and retry Automation on the mobile website",
        date: "November 14, 2026",
        dateLabel: "Released",
        summary:
          "If you’ve reached the Free Personal one-grow limit, tap Compare plans in Grows or New Grow to review your options. In Grow Automation, if policies or recent events fail to load, the list that loaded stays visible. Tap Retry to reload both lists for the same grow."
      },
      {
        id: "mobile-grow-recovery-and-forum-reporting",
        title: "Pick up where you left off on the mobile website",
        date: "November 12, 2026",
        dateLabel: "Released",
        summary:
          "If Grow Overview, Journal, Timeline or Plants has trouble loading, tap Retry to reload the same grow. Journal keeps your filter, and Timeline keeps your filter, zoom and view. Add Plant keeps your draft after a rejected save. If you see Check plants after a save attempt, use it to review the list before submitting again. Drafts opened from Personal Home show the selected grow’s name when available, and Back returns to Home. Signed-in Free members can use Report on visible Forum posts by other members."
      },
      {
        id: "personal-home-grow-journal-shortcuts",
        title: "Get back to your active grow faster",
        date: "November 12, 2026",
        dateLabel: "Released",
        summary:
          "On the website, Personal Home puts Open grow and Add journal entry above the feed when you have an active grow. Add Photo opens the journal with Photos first and that grow already selected. Tap Attach Photos when you’re ready."
      },
      {
        id: "assistant-photo-privacy",
        title: "Clearer AI privacy and GPS protection for photos",
        date: "November 11, 2026",
        dateLabel: "Released",
        summary:
          "Our Privacy Policy explains what GrowPathAI may share with OpenAI to answer a request. For Assistant and photo diagnosis, GrowPathAI removes embedded GPS information from the copy of the photo it sends to OpenAI. The original upload is unchanged."
      },
      {
        id: "pink-magic-family-tree",
        title: "Explore the Bulgarian Pink Magic family tree",
        date: "November 9, 2026",
        dateLabel: "Released",
        summary:
          "On the website, open Personal Tools → Crop references to find the Bulgarian Pink Magic tomato in Genetics Inventory. The tree shows Opal Zi’s reported selection from unnamed pink tomatoes grown in Bulgarian villages, links to the sources and marks earlier ancestry as Unknown parentage. It’s a read-only cultivar reference."
      },
      {
        id: "personal-home-grow-setup-recovery",
        title: "Find grow setup and sign-in help on Personal Home",
        date: "November 8, 2026",
        dateLabel: "Released",
        summary:
          "On the website, Create Grow appears above the feed if your Personal account can create grows and has no active grow. If the overview fails to load, select Retry. If Home can’t load the overview with your current sign-in, it also offers Sign in again."
      },
      {
        id: "website-plan-signup",
        title: "Go from Pricing or a demo straight to signup",
        date: "November 7, 2026",
        dateLabel: "Released",
        summary:
          "Choose Pro Grower, Commercial or Facility from Pricing or a matching demo story. The signup form opens with your plan selected, and you can change it before creating an account. After you verify your email and sign in, you can review the plan before choosing whether to subscribe. For Facility, choose the team workspace first so billing applies to the right workspace."
      },
      {
        id: "assistant-photo-recovery",
        title: "Photo replies, request recovery and mobile scrolling",
        date: "November 4, 2026",
        dateLabel: "Released",
        summary:
          "The Assistant keeps the question and selected photos after a failed request and explains when the credit outcome is unknown. It does not retry automatically. Mobile scrolling reaches the composer and Send, and the connection banner respects screen safe areas. Multi-photo requests retain original image detail while bounding optional crops and memory admission. Photo answers now receive clearer instructions to separate visible observations, tentative interpretations and what the images cannot establish; appearance alone must not establish fruit maturity or unscaled tree height. Ordinary photo replies no longer inherit unrelated task links or grow-builder shortcuts, and request image references are released after streaming or failure. These controls have focused local verification; they do not establish universal answer accuracy, immediate server-memory recovery or physical-iPhone acceptance. Existing explicit SOP, inventory, Plant ID and text-only workflows retain their separate controls."
      },
      {
        id: "plant-id-candidates-references",
        title: "Plant ID candidates, saved results and reviewed references",
        date: "October 27, 2026",
        dateLabel: "Released",
        summary:
          "Species / Crop Identification uses photos first, preserves supported tentative candidates and alternatives, and keeps saved-result provenance and recovery. Its selected vision-model connection supports longer waits without starting a duplicate analysis. Reference details distinguish reviewed botanical information from visual hypotheses and user-supplied names. A reviewed white-clover record and four source-bound traits were added. Small development comparisons informed these repairs; they are not a representative accuracy score. Cultivar identity, broad reference coverage and independent recognition accuracy remain under review. Uploaded photos are not automatically added to a training database."
      },
      {
        id: "creator-sharing-preview-repairs",
        title: "Clearer creator and video sharing previews",
        date: "October 21, 2026",
        dateLabel: "Released",
        summary:
          "Eligible public creator-profile links now provide creator-specific preview information instead of a generic homepage card. Bluesky share text respects its post limits and existing video links carry the selected video's preview. Signed-in LinkedIn and Bluesky composer checks passed for the recorded profile, video and discussion cases; previews were discarded without posting. Private and withdrawn content keeps its access safeguards. Posted-recipient results, phone share sheets and other platforms remain separate checks."
      },
      {
        id: "course-documents-delivery-check",
        title: "Protected course documents verified in a bounded release check",
        date: "October 15, 2026",
        dateLabel: "Verified",
        summary:
          "A controlled production check verified protected PDF, DOCX and XLSX delivery for the authorized owner and learner, saved-lesson access and durability across a same-version deployment. Synthetic files were used and the temporary course/configuration was restored. The minimal DOCX visual check does not certify every complex layout. General public document activation and native/device coverage remain separate; this completed check is no longer waiting on initial file delivery."
      },
      {
        id: "course-selling-rights-setup",
        title: "Clearer course sellers, customer rights and payment setup",
        date: "October 31, 2026",
        dateLabel: "Released",
        summary:
          "Course terms and buyer review explain the independent creator's seller role, with GrowPathAI providing the marketplace and selling its own offerings separately. New course-payment setup follows the existing seller connection and shows capability readiness separately from publication. The confirmation checkbox and label are easier to see and select. Customer-rights information is clearer, while course content restrictions preserve purchase history and refund/support access. A display name or readiness label does not verify every seller's legal identity or territory eligibility. Course gifting remains unavailable pending its separate launch review."
      },
      {
        id: "gardening-facility-information",
        title: "General gardening information and Facility connections",
        date: "October 22, 2026",
        dateLabel: "Released",
        summary:
          "Public and Facility wording describes GrowPathAI as a general gardening, cultivation and plant-education platform. Facility management leads with daily operations and explains optional compliance-system connections in context. Dispensary discovery and its direct public handoffs are unavailable while their separate market requirements remain unresolved. Operator and founder information distinguish the current business from a planned LLC. Ordinary gardening stores, private grows and existing course access rules retain their own boundaries."
      },
      {
        id: "production-runtime-maintenance",
        title: "Production runtime security maintenance",
        date: "October 23, 2026",
        dateLabel: "Released",
        summary:
          "The production API and website build runtime received the reviewed Node.js security update. Focused startup, installed dependency and web-export checks supported the release. This note covers that production patch; staging runtime work and separate recovery or credential operations remain outside its completion."
      },
      {
        id: "inventory-archive-export-safety",
        title: "Inventory records, safer audit downloads and stock-linked checkout",
        date: "October 12, 2026",
        dateLabel: "Released",
        summary:
          "Commercial Inventory offers Archive Item with a confirmation naming the saved record. Cancel preserves unfinished edits; archiving keeps the record and audit history, and existing server rules reject items or active lots with stock remaining. Commercial and Facility audit exports ignore pending responses after you leave the screen, including tab changes; a fresh export remains available after the earlier request settles. A file already downloaded cannot be recalled. The October 9 archive and download release is retained. Synthetic staging checks passed separate Commercial and Facility record isolation, same-browser account switching, Staff and Viewer create denial, delayed-download recovery, and interrupted zero-stock import resume. A Sandbox purchase and repeat delivery of its signed payment event deducted stock only once. Test inventory was archived and temporary test access restored. An existing production record also passed older-history paging. On October 12, stock-linked storefront checkout was enabled in production after the old instance stopped and read-only index and stock checks passed; new checkout reopened after readiness verification. No real purchase was made for this release. Existing payment eligibility, regulated-product restrictions and access rules remain unchanged."
      },
      {
        id: "business-receipt-upload-readiness",
        title: "Receipt upload availability matches the service",
        date: "October 6, 2026",
        dateLabel: "Released",
        summary:
          "Business Desk receipt intake no longer promises uploads while protected-file checks are unavailable or still loading. Add receipt waits for supported file types, and Retry checks availability without sending a file or clearing manual entries. Existing saved-receipt access and AI extraction checks remain separate. This corrects the interface; it does not activate new scanning infrastructure or Facility course-document uploads."
      },
      {
        id: "public-guided-story-walkthroughs",
        title: "Follow five sample workflows before signing up",
        date: "October 12, 2026",
        dateLabel: "Released",
        summary:
          "Explore Free, Pro, seller, creator and Facility stories through guided steps, reviewed screenshots and matching next actions. Audience pages link to the relevant story, with keyboard controls and narrow-screen reading layouts. Labeled synthetic examples distinguish export preparation, protected-delivery readiness, author previews and recorded task history from completed downloads, sales, learner access or physical work. The October 5 repairs remain: Personal comparisons, saved reports and linked tasks retain the selected Personal workspace, journal reference dates keep their saved calendar day, and the response-assembly error affecting text-only AI answers is fixed. On October 12, audience pages and the Pro demo gained clearer descriptions of existing saved-result-to-log/task controls, crop-aware planning and reviewed historical CSV imports, eligible paid Personal web PDFs with dated notes and permitted photos, Commercial lead follow-up and inventory-linked care, learner progress and linked discussions, and ready hosted replays. This is a copy update, not a new feature engine. Historical imports do not promise universal live device control; linked Forum discussions retain their separate visibility and participation rules. Automatic outreach or fulfillment, native-app PDF, original-photo backups, guest backstage and tips are not included. Genuine, permissioned testimonials remain separate. Plan limits and privacy rules are unchanged."
      },
      {
        id: "public-product-screenshots",
        title: "See the diagnosis form and Facility workspace",
        date: "October 5, 2026",
        dateLabel: "Released",
        summary:
          "The public Features, grower and Facility pages now show reviewed screenshots of the actual interface, with full-size links and readable descriptions. Both examples also appear beside the no-signup journal demo. The diagnosis notes are synthetic and unsent; Facility counts are test records, not customer results or compliance certification. No private account records or AI results were published."
      },
      {
        id: "public-journal-demo",
        title: "Explore each account type without signing up",
        date: "October 5, 2026",
        dateLabel: "Released",
        summary:
          "The no-signup demo now has Free, Pro, Commercial and Facility exploration options, each with practical highlights, plan limits and a labeled screenshot. Free focuses on one tracked plant plus available care tools around the house, not unlimited tracking or AI. The five-entry journal, vertical reading view and fixed demo share link remain available. Screenshots use synthetic records; the plant illustration is AI-generated, not a customer result. Approved, permissioned grower feedback can appear separately and stays hidden when empty. Updates now shows days since each milestone's latest recorded release; planning dates do not count. Genuine customer stories and additional real-output evidence remain separate work."
      },
      {
        id: "private-feedback-collection",
        title: "Private feedback and optional customer stories",
        date: "October 4, 2026",
        dateLabel: "Released",
        summary:
          "Share your experience from your account with an optional photo and an exact preview. Feedback stays private unless you separately allow website publication and an Admin approves that version. You can withdraw it later. Test submissions are excluded from the public feed, and feedback is not sent for AI use. The collection and review workflow is live; genuine customer stories still need to be submitted and reviewed."
      },
      {
        id: "public-website-audit",
        title: "Clearer grow journals, plans and public discovery",
        date: "October 14, 2026",
        dateLabel: "Released",
        summary:
          "The homepage and personal-grower page explain how to keep this run's lessons for the next one, alongside Jay's supplied portrait, founder story, show link, professional LinkedIn profile and company context. Pro pricing compares separate journal tools without promising savings. The October 8 release clarifies how Facility room work differs from required compliance records, without claiming to replace a compliance system. Pricing links directly to a labeled synthetic history answer and grow comparison before signup. Registration fields are easier to read on narrow screens. Public pages connect the website and organization information to the existing brand logo, add factual feature/storefront/course definitions, and record reviewed static-page modification dates without inventing dates for live catalogs. Public-page navigation includes About and Contact. Features links to Forum groups and deliberately shared plant observations; the signed-in campaign workspace is excluded from the public sitemap and marked not to index, without removing campaign tools. On October 14, the homepage made AI help explicit above its existing journal headline. Home and Pricing now place no-card and eligible-checkout details beside signup. A homepage section links to dated public plant observations, courses and Forum discussions; Forum access still requires sign-in. Public posts are not customer reviews, usage counts or verified growing results. Production Pricing passed a 375px browser layout check; this is not physical-phone acceptance or a new native release. The permission-controlled customer-story feed stays hidden when empty. Prices, plan limits and private analytics boundaries are unchanged. Real-user testimonials are deferred until genuine feedback and publication permission are available; verified usage proof and outside endorsements still need real material."
      },
      {
        id: "course-media-playback-recovery",
        title: "Course media recovery and verified discussion links",
        date: "October 5, 2026",
        dateLabel: "Released",
        summary:
          "Switching lessons, video sources, accounts or workspaces clears the previous player and requires fresh third-party playback consent. Failed protected-video reads offer Retry while keeping the written summary available. Delayed document and audio requests now stop when you leave the course or switch accounts or workspaces. Retrying media does not complete a lesson, enroll you or change payments. A separate learner account also verified Open Discussion from a free Facility-only course to its saved discussion, including a full-page reload, using synthetic staging records. The test course was unpublished and archived afterward. A Facility-only course does not make its linked public discussion private. Existing access rules and layout stay unchanged."
      },
      {
        id: "course-lesson-authoring-guards",
        title: "Safer saved-course lesson editing",
        date: "October 2, 2026",
        dateLabel: "Released",
        summary:
          "Lesson editors verify the selected saved course and ownership before showing fields. Published courses now enforce the existing unpublish-before-editing rule, including when a course changes during a save. Failed reads offer Retry; switching courses or accounts clears the previous editor, and Back returns safely. Pricing, enrollment and the existing layout stay unchanged."
      },
      {
        id: "course-analytics-readiness",
        title: "Reliable course analytics and return navigation",
        date: "October 2, 2026",
        dateLabel: "Released",
        summary:
          "Course Analytics now opens the selected saved course correctly, offers Retry when courses or metrics cannot load, and prevents older responses from replacing a newer selection. Lesson-only reports label course totals as unavailable instead of showing false zeros. Back returns to Commercial Courses when opened there. Payments, permissions, course content and the existing layout stay unchanged."
      },
      {
        id: "commercial-course-list-readiness",
        title: "Clearer Commercial course loading and retry",
        date: "October 2, 2026",
        dateLabel: "Released",
        summary:
          "Commercial Courses no longer shows zero counts or an empty list when saved courses cannot load. Retry keeps unfinished forms; previously loaded courses are labeled during refresh or failure. Unavailable Product Line choices are reported separately. Course creation, publishing, access, payments and the existing layout stay unchanged."
      },
      {
        id: "course-builder-source-return",
        title: "Creator profiles, links and tool navigation",
        date: "October 9, 2026",
        dateLabel: "Released",
        summary:
          "Personal More groups the existing course catalog, video library and Live Studio under Creator tools. No separate creator signup is required; existing permissions and storage limits still apply. Billing and seller payouts are labeled as optional setup for eligible paid sales, not creator activation. Opening a tool does not publish content or start a broadcast. The earlier Course Builder return fix remains: Back returns to the Commercial Courses, Storefront or Personal Courses page that opened it, including after a reload. Unsupported return links use normal history and a safe default. Course content, publishing, payments and permissions stay unchanged. Personal Profile now saves creator names, bios and HTTPS links as private drafts until reviewed publication. Later draft edits stay private; withdrawal removes published profile details while keeping the draft and existing videos. Copy Link omits editor parameters; long names wrap on narrow screens, and preview Back returns to the editor after reload. Synthetic staging checks verified save/reload, publication, draft isolation and withdrawal. On October 12, an ordinary Free account also passed synthetic draft save/reload, reviewed publication, copied-link viewing, public-read verification, preview Back after reload, withdrawal and blank-draft restoration. This adds evidence for the existing release, not a new feature. Ordinary paid-Pro accounts, accounts confirmed to have no prior videos, native devices and external social composers remain unverified."
      },
      {
        id: "commercial-brand-profile-readiness",
        title: "Reliable saved Brand Profile details",
        date: "October 2, 2026",
        dateLabel: "Released",
        summary:
          "Brand Profile now shows saved storefront visibility consistently and keeps the public address tied to the saved slug. Unavailable reads provide Retry and cannot enable a blank save. Saving locks competing edits, preserves failed drafts and distinguishes a saved profile from an unsuccessful refresh. Publication, billing, privacy rules and the existing layout stay unchanged."
      },
      {
        id: "commercial-setup-readiness",
        title: "Clearer Product Lines, Batches and Inventory loading",
        date: "October 2, 2026",
        dateLabel: "Released",
        summary:
          "Product Lines and Batches now wait for saved records before creation or batch AI fill; failed reads no longer look like empty lists. Retry keeps unfinished forms. Inventory Support distinguishes unknown totals from zero stock and labels previously loaded records after a refresh failure. Calculations, permissions, publication rules and the existing layout stay unchanged."
      },
      {
        id: "commercial-trials-readiness",
        title: "Clearer Product Trial loading and retry",
        date: "October 8, 2026",
        dateLabel: "Released",
        summary:
          "Product Trials no longer claims there are no trials or saved links when records cannot load. Retry keeps your unfinished form and restores saved choices before ordinary or concept-trial creation resumes. Readable record choices now announce their selected state on web, and trial details have one page heading instead of a duplicate technical route title. Synthetic staging checks verified an ordinary private trial's create, edit, full reload, linked Evidence Run and reversible archive. These checks are not public product-performance or sales evidence. Prices, artwork and publication rules stay unchanged."
      },
      {
        id: "commercial-evidence-readiness",
        title: "Clearer evidence-run loading and retry",
        date: "October 8, 2026",
        dateLabel: "Released",
        summary:
          "Commercial Evidence Runs no longer shows zero runs or missing linked products when its records cannot load. Retry preserves the unfinished form and restores saved choices before creation becomes available. Status and privacy choices now announce their selected state on web, and details have one page heading. A private synthetic staging run retained its edited summary after full reload and was reversibly archived; nothing was published. Publication rules, saved evidence and AI credits are unchanged."
      },
      {
        id: "commercial-diagnosis-return",
        title: "Commercial pages return to their starting menu",
        date: "October 6, 2026",
        dateLabel: "Released",
        summary:
          "Back from a standalone Commercial Plant Diagnosis now returns to Commercial Tools instead of jumping to the dashboard. External Channels and Public Links return to Commercial More, including after a reload, instead of following unrelated tab history. Returning does not connect an external account or edit a link. Grow-, plant- and saved-run-linked navigation stays unchanged, as do Personal and Facility navigation. No AI execution, credit, permission or layout changes."
      },
      {
        id: "commercial-tasks-readiness",
        title: "Clearer task loading and retry",
        date: "October 1, 2026",
        dateLabel: "Released",
        summary:
          "Commercial Tasks no longer shows an empty queue when its list cannot load. Retry preserves your unfinished task, and failed refreshes label previously loaded records. A saved task and a failed list refresh now show separate feedback. Scheduling, completion, task links and the existing layout stay unchanged."
      },
      {
        id: "commercial-product-editor-readiness",
        title: "Safer loading before product editing",
        date: "October 1, 2026",
        dateLabel: "Released",
        summary:
          "The seller product editor now waits for the correct saved product before offering Save, Publish or record-specific tools. Unavailable records provide Retry and safe return links; late responses from a previous product cannot replace the current record. Prices, publication rules and the normal editor layout stay unchanged."
      },
      {
        id: "commercial-products-readiness",
        title: "Reliable product catalog loading and retry",
        date: "October 1, 2026",
        dateLabel: "Released",
        summary:
          "Commercial Products no longer shows zero products or an empty store while its catalog is unavailable. Refresh and Retry preserve your unfinished form, label previously loaded products, and restore current records before creation or catalog actions resume. Prices, publication rules and the existing layout stay unchanged."
      },
      {
        id: "commercial-analytics-snapshot",
        title: "Clearer Commercial Analytics snapshots",
        date: "October 1, 2026",
        dateLabel: "Released",
        summary:
          "Commercial Analytics now labels previously loaded activity during a refresh or after failure. Empty revenue breakdowns show a clear no-revenue or unavailable message instead of a blank line, while recorded currencies stay separate. Retry updates the existing counts; orders, payments, prices and the layout stay unchanged."
      },
      {
        id: "hosted-studio-readiness",
        title: "Clearer Live Studio readiness and retry",
        date: "October 1, 2026",
        dateLabel: "Released",
        summary:
          "Live Studio now distinguishes checking, unavailable hosting reads and a confirmed disabled configuration. Retry keeps your draft and saved channel choice without starting a broadcast. Hosted saving waits for a successful current-account check; account changes discard old readiness results. Stream limits, billing, publication rules and the existing layout stay unchanged. This does not add a guest waiting room."
      },
      {
        id: "marketing-planner-readiness",
        title: "Reliable Marketing Planner loading and retry",
        date: "October 1, 2026",
        dateLabel: "Released",
        summary:
          "Marketing Planner no longer shows zero plans or an empty list when loading fails. Retry keeps your unfinished form, and a failed refresh labels previously loaded plans and totals. Existing plan creation, linked destinations, budgets and campaign publishing stay unchanged; GrowPath does not execute ad-platform spending."
      },
      {
        id: "campaign-feed-readiness",
        title: "Connected product campaigns and clearer recovery",
        date: "October 9, 2026",
        dateLabel: "Released",
        summary:
          "Create Campaign on a published product now carries that product's saved text, image and destination into an unsaved form for review, instead of opening a blank form. Only products still published in the signed-in seller's catalog are loaded. Publishing waits for the current image preview to load; a failed image offers Retry or replacement without losing the draft. Feed/Campaigns separates unavailable results from an empty feed and provides Retry campaigns. Retrying preserves unfinished edits and does not publish anything. Nothing is automatically published; prices, placements and server publication rules stay unchanged. Owners can unpublish standard Feed campaigns while retaining records and analytics; fresh Feed and share-preview requests no longer show them. Public author details exclude private account fields. Campaign times follow the displayed device timezone, with invalid or ambiguous clock-change times blocked."
      },
      {
        id: "seller-summary-readiness",
        title: "Clearer seller Analytics loading and recovery",
        date: "October 1, 2026",
        dateLabel: "Released",
        summary:
          "Storefront Offers Analytics now waits for a successful load before showing Content Performance or an empty-offers message. Failed reads remain retryable, and refresh failures keep labeled previous results. Sales and Analytics retain their existing summaries; offer revenue is not a payment-date ledger or payout statement. Prices, downloads, checkout rules and the existing layout stay unchanged."
      },
      {
        id: "seller-offers-readiness",
        title: "Clearer seller offer loading and recovery",
        date: "September 29, 2026",
        dateLabel: "Released",
        summary:
          "My Storefront Offers no longer says there are no offers before loading succeeds. Failed reads keep a retry path, refresh failures retain clearly labeled saved results, and Create Offer waits for the initial load. Existing offer publication, prices, downloads and checkout rules stay unchanged."
      },
      {
        id: "commercial-dashboard-readiness",
        title: "Clearer Commercial dashboard loading and retry",
        date: "September 29, 2026",
        dateLabel: "Released",
        summary:
          "Loading or unavailable dashboard data no longer appears as an empty, unpublished store. Saved status and counts appear after a successful read, and failed reads offer Retry dashboard while navigation stays available. Account changes discard old results. Store records, checkout rules, and the existing layout stay unchanged."
      },
      {
        id: "storefront-dashboard-publication",
        title: "Accurate storefront publication status",
        date: "September 29, 2026",
        dateLabel: "Released",
        summary:
          "The Commercial dashboard now uses the same saved publication flag as Storefront settings, so a published store is no longer incorrectly labeled draft. This is a status-display correction only: it does not publish stores, change checkout eligibility, or alter the existing layout."
      },
      {
        id: "hosted-private-preview-replay",
        title: "Private hosted Live previews and reliable replay status",
        date: "September 29, 2026",
        dateLabel: "Released",
        summary:
          "Hosts can now watch authorized video in an unpublished hosted session. Stopping OBS keeps the ended or replay state instead of reverting to connecting. A private synthetic broadcast replay played through to the end on the live website. An existing public test replay also played in a signed-out private browser; chat still required sign-in. Drafts remain private; viewer permissions and the existing layout stay unchanged. These hosted replay checks are complete; the broader app review continues."
      },
      {
        id: "purchased-library-readiness",
        title: "Clearer purchased-library errors and retry",
        date: "September 28, 2026",
        dateLabel: "Released",
        summary:
          "A failed purchase-library request no longer says your library is empty. Loading, unavailable, and confirmed-empty results stay separate, with an explicit retry for failed reads. Retrying does not buy or download anything. Existing purchases, payment rules, authorized downloads, and the normal library layout stay unchanged."
      },
      {
        id: "grow-list-readiness",
        title: "Clearer grow and task loading",
        date: "October 5, 2026",
        dateLabel: "Released",
        summary:
          "A failed grow-list request or expired sign-in no longer appears as a full or empty account. Loading and retries show their own status; grow counts, empty-state guidance, and limit warnings use successfully loaded records. Grow-specific task queues now also distinguish failed reads from empty lists, offer Retry without clearing unfinished input, and label previously loaded tasks if a refresh fails. A failed read no longer says a linked task was removed. Existing grow limits, permissions, saved records, and the normal page layout stay unchanged."
      },
      {
        id: "timeline-export-return",
        title: "Personal timeline PDFs, saved photos and a clear return",
        date: "October 9, 2026",
        dateLabel: "Released",
        summary:
          "Eligible Personal growers can now download a real PDF with dated entries and saved photos on web. Journal photos appear once with their entry, rather than again as a separate photo-added event. The PDF is a bounded selected-grow snapshot, not a complete backup or compliance certificate; each photo must fit within 8 MiB. Failed source or photo checks save no partial PDF and offer a retry. Visual HTML still includes prepared photos inside the HTML file; CSV and original photos are unchanged. Opening export from a Personal grow's timeline keeps Back pointed to that timeline, including when export is locked by your plan. Export permissions, published shares, and the existing layout stay unchanged. Native PDF and separate Commercial export checks remain open; native visual-timeline sharing remains text-only."
      },
      {
        id: "general-crop-calendar-access",
        title: "Open the grow planner for general crops",
        date: "September 28, 2026",
        dateLabel: "Released",
        summary:
          "Grow Planner / Auto Grow Calendar no longer asks herb and other general-crop growers to enable cannabis content before opening their plan. The selected grow stays attached. Cannabis-only tools, account permissions, AI-credit rules, and the existing layout stay unchanged; opening the planner does not generate tasks."
      },
      {
        id: "live-gift-follow-up",
        title: "Live subscription gift announcements verified",
        date: "September 28, 2026",
        dateLabel: "Sandbox check completed",
        summary:
          "A Live-linked subscription gift passed Sandbox checks for one announcement visible to host and viewer, retained after reload without exposing recipient details. No real money moved, and existing payment and claim behavior is unchanged. Broadcast-provider and outside-picker checks remain separate; course gifting remains planned."
      },
      {
        id: "product-checkout-request-safety",
        title: "Safer product checkout requests and retries",
        date: "October 6, 2026",
        dateLabel: "Released",
        summary:
          "Buy on storefront cards and product details now prevents overlapping checkout requests on the same page. Responses arriving after you leave or change accounts or products cannot open checkout or replace current feedback. Stock and service errors remain readable, with a deliberate retry after the request finishes. This does not cancel an existing checkout or claim stock is available; prices, payment and purchase-interest rules stay unchanged. Explicit checkout restrictions also take precedence over older checkout settings: interest-only and route-review listings cannot gain a Buy button from a saved price ID or link. Inventory sales have not been activated."
      },
      {
        id: "course-loading-readiness",
        title: "Clearer course loading and access messages",
        date: "September 27, 2026",
        dateLabel: "Released",
        summary:
          "Course catalogs and details now wait for sign-in and access checks before showing an access-denied message. Failed access checks show a separate recovery message instead of an endless loading state. Public previews, owner and Facility permissions, enrollment and payment rules stay unchanged."
      },
      {
        id: "free-course-signup-return",
        title: "Keep your course link through verified signup",
        date: "October 12, 2026",
        dateLabel: "Released",
        summary:
          "Signup from a public course now keeps that destination through email verification and matching-account sign-in in the same or another browser for up to one hour. Choosing Pro retains normal onboarding and offers a separate Return to course action alongside checkout; selecting Pro does not activate paid access. Returning never enrolls, purchases or unlocks paid lessons automatically. Synthetic staging checks verified an unpaid Pro-choice course return after sign-in in another browser, a retained return after reload and no repeat return after use. Physical-phone and native-app checks, active paid-Pro creator tools and course gifting remain separate work."
      },
      {
        id: "product-description-display",
        title: "Product descriptions without repeated text",
        date: "September 27, 2026",
        dateLabel: "Released",
        summary:
          "Product details now show identical description and short-description text only once. Different text remains visible in its original order. Saved product information, sharing, purchase-interest controls and checkout stay unchanged."
      },
      {
        id: "discover-product-destinations",
        title: "Consistent product links in Discover",
        date: "September 27, 2026",
        dateLabel: "Released",
        summary:
          "Opening a product in Discover and signing in to record interest now use the same saved product address. Incomplete product details return safely to the catalog or plain sign-in instead of guessing a destination. Trial links and the existing browsing layout stay unchanged. Navigation never submits interest or starts a purchase."
      },
      {
        id: "product-interest-signin-return",
        title: "More reliable product-interest sign-in links",
        date: "September 27, 2026",
        dateLabel: "Released",
        summary:
          "Product-interest links on storefront cards and product details now use the saved product address when sending you to sign in, even when you arrived through an alternate address. Invalid product details fall back safely to sign-in. Signing in never records an answer or makes a purchase automatically; you still choose your response. Discover's product links are listed in their own release note."
      },
      {
        id: "free-product-signup-return",
        title: "Keep your product link through verified signup",
        date: "October 12, 2026",
        dateLabel: "Released",
        summary:
          "Signup from a saved product now keeps that destination through email verification and matching-account sign-in in the same or another browser for up to one hour. Existing onboarding remains in place. The October 9 recovery fix is retained: opening a different email-verification link clears the previous link's result and account hint while the new link is checked. Returning never purchases or records interest automatically. Synthetic staging checks verified a Free product return after sign-in in another browser, reload and no repeat return after use. Physical-phone and native-app checks remain separate. Course signup and the unpaid Pro-choice return are covered in the course release note."
      },
      {
        id: "course-discovery-signin",
        title: "Clearer course previews and sign-in",
        date: "September 27, 2026",
        dateLabel: "Released",
        summary:
          "Signed-out course visitors now see public previews and a clear sign-in action instead of personal payment and progress controls. Existing-account sign-in returns to the saved course without automatically enrolling or opening checkout. Account and course changes clear earlier learner state. Paid content, seller permissions and payment rules stay protected; course gifting remains separate work. Free-account course signup is covered in its own release note."
      },
      {
        id: "product-buy-signin-return",
        title: "Safer sign-in from product purchases",
        date: "September 27, 2026",
        dateLabel: "Released",
        summary:
          "Signed-out shoppers choosing Buy on storefront cards or ordinary product details now go to sign in and return to the same product when its saved identity is verified. Signing in does not place an order or open checkout automatically. Existing purchase-interest, eligibility and payment rules stay unchanged. Free-product signup continuation is listed in its own release note."
      },
      {
        id: "product-line-safety",
        title: "Reliable product collections and safer editing",
        date: "October 5, 2026",
        dateLabel: "Released",
        summary:
          "Public store collections consistently include products assigned to the selected collection. Seller editing waits for the correct saved product line, with clear recovery when a record is unavailable. Collection details now show their own heading without a duplicate technical route title. Synthetic staging checks verified product and storefront description save/reload/restoration, collection create/edit/archive, and product-link copying and reopening. These checks do not establish payment or sales results. Existing storefront design, publication permissions, prices and checkout rules stay unchanged."
      },
      {
        id: "store-directory-recovery",
        title: "Store discovery and safer seller setup",
        date: "October 5, 2026",
        dateLabel: "Released",
        summary:
          "The store directory shows public stores without requiring a search first, remembers your search when you return, and offers clear and retry controls. Seller setup prevents saving after a failed load, and public previews use the saved store address. Seller payout checks now distinguish unavailable verification from a disconnected account: refresh does not prompt you to create another payout account when the status cannot be read. Existing page layout, permissions, location choices and checkout rules are unchanged."
      },
      {
        id: "shopping-browse-paths",
        title: "Clearer product browsing and store links",
        date: "October 6, 2026",
        dateLabel: "Released",
        summary:
          "Discover rows now have visible previous/next controls. View all Products, Offers & Trials opens a searchable catalog, and product details link directly to the full owning store. Storefronts also offer Copy Store Link beside Share Store, with a selectable link if automatic copying is unavailable. Failed store and product reads offer Retry and a return to browsing, without calling an unavailable shop empty or a product removed. Switching stores, products or accounts discards earlier results. Existing customers signing in to record product interest return to that product. Interest-only items remain separate from purchases; checkout and privacy rules are unchanged."
      },
      {
        id: "journal-large-photo-upload",
        title: "Larger journal photos and safer retries",
        date: "September 27, 2026",
        dateLabel: "Released",
        summary:
          "Journal uploads now prepare oversized supported images to fit the upload limit without changing the original file on your device. Add photos to new or existing entries, and retry a failed save without uploading completed photos again. The New Grow screen distinguishes a failed count check from a reached limit; the separate grow-list display correction is listed in its own update. A 14 MB JPEG passed staging save, append, and recovery checks; format support still depends on your browser or device."
      },
      {
        id: "account-admin-controls",
        title: "Account management and complimentary access",
        date: "October 8, 2026",
        dateLabel: "Released",
        summary:
          "Admin account quarantine and restoration, plus complimentary invitation resend, claim and revoke, retain their completed synthetic checks. The October 8 release checks the verified invitation recipient before Facility workspace ownership and provides clearer account-switching recovery when access cannot be claimed. Workspace ownership requirements remain unchanged; this release does not claim every individual invitation has been activated. These controls do not automatically remove accounts or cancel paid subscriptions."
      },
      {
        id: "admin-case-management",
        title: "Private Admin case-management tools",
        date: "September 22, 2026",
        dateLabel: "Status confirmed",
        summary:
          "The existing private Admin interface includes case notes, restricted reporting, and reviewed evidence controls. Synthetic reporting and notification checks are complete. The later two-admin export check is recorded in this milestone."
      },
      {
        id: "timeline-mobile-heading",
        title: "Timeline headings that fit on phones",
        date: "September 21, 2026",
        dateLabel: "Released",
        summary:
          "Grow titles and milestone counts remain visible on narrow screens. The phone-width fix was verified in production without changing timeline photos, dates, or sharing destinations."
      },
      {
        id: "grow-journal-completion",
        title: "Cleaner grow and journal creation",
        date: "September 20, 2026",
        dateLabel: "Released",
        summary:
          "The new-grow success popup closes when you choose your next step. After a journal entry saves successfully, its completed draft and photo selections clear so they are not reused in the next entry. Failed saves keep the draft available to retry."
      },
      {
        id: "timeline-photos-sharing",
        title: "Visual grow stories and journal photos",
        date: "September 19, 2026",
        dateLabel: "Released",
        summary:
          "Add photos to older journal entries and share a reviewed horizontal grow story with clickable milestones and photos. Share Timeline opens the existing sharing review. Visual Flow and Detailed List keep each journal entry with its photos instead of repeating separate photo-added rows. The Facebook preview was verified live with multiple dated points and selected photos. Sharing uses your published snapshot; later private edits need a new reviewed publication."
      },
      {
        id: "profile-age-confirmation",
        title: "Complete missing age information in Profile",
        date: "September 19, 2026",
        dateLabel: "Released",
        summary:
          "Older accounts missing age information can now complete the age-confirmation step in Profile. Content visibility remains a separate choice; this does not change existing age records or publish anything."
      },
      {
        id: "subscription-checkout",
        title: "Subscription checkout and recovery",
        date: "September 15, 2026",
        dateLabel: "Released",
        summary:
          "Monthly and yearly checkout for Pro, Commercial, and Facility plans has been updated, including recovery of an interrupted checkout."
      },
      {
        id: "facility-billing",
        title: "Billing for your facility workspace",
        date: "September 15, 2026",
        dateLabel: "Released",
        summary:
          "Facility checkout is tied to the selected workspace, with its owner, staff, and viewers covered by that workspace subscription."
      },
      {
        id: "commerce-checkout",
        title: "Course, storefront, and marketplace checkout",
        date: "September 15, 2026",
        dateLabel: "Released",
        summary:
          "Purchase checkout includes interrupted-checkout recovery and duplicate-payment protection. Digital purchases use verified access and download delivery."
      },
      {
        id: "commerce-refunds-sellers",
        title: "Purchase refunds and seller payments",
        date: "September 15, 2026",
        dateLabel: "Released",
        summary:
          "Refund handling and Stripe seller allocation have been updated. Purchase, partial/full refund, and seller-allocation flows passed Sandbox checks; those checks did not move real money or verify a bank payout."
      },
      {
        id: "facility-dashboard-readiness",
        title: "Clearer Facility records and safer task actions",
        date: "October 4, 2026",
        dateLabel: "Released",
        summary:
          "Saved AI Runs now distinguishes a failed read from an empty history, offers Refresh/Retry, and labels previously loaded results after refresh failure. Changing the filter or workspace discards older responses. Reviewing or retrying history does not rerun AI or spend credits. " +
          "Integration connections, providers and grow spaces now distinguish unavailable reads from empty lists, offer Refresh/Retry, and label retained information until recovery. Setup and history actions wait for current records; switching grow or workspace discards older review results and stops follow-on requests. Confirmed saves and refresh errors have separate feedback. Integration grow choices preserve the selected destination after failed reads. Provider contracts, credentials, imported data and controller permissions are unchanged. " +
          "Audit lists, details and record history now offer Refresh/Retry, label previously loaded evidence after failed refreshes, and discard old results when the account or workspace changes. Saved history and access rules are unchanged. Facility Analytics keeps unavailable metrics unknown, labels previously loaded results after a failed refresh, and offers Retry without changing recorded calculations. " +
          "Facility pages now restore the selected workspace correctly after a reload. If restoration is unavailable, Retry and Select Facility provide a safe way back. Team reads no longer turn connection failures into zero members; Retry retains unfinished invitation input and access-changing controls wait for current records. Existing memberships and permissions are unchanged. " +
          "Unavailable dashboard, room, grow, task, plant and journal records stay unknown instead of appearing as zero, empty, missing or Clear. Retry restores readable counts and preserves unfinished room forms, task edits and crop choices; failed refreshes label previously loaded data. Dashboard plant counts now recognize the returned plant records. Plants and Journal have visible Refresh/Retry, preserve unfinished input after read or save failures, and keep previous counts labeled until recovery. Readable tasks remain visible if team choices fail, while assignment waits for recovery. Record changes wait for readable data, and refresh cannot overlap a save. Changing account, Facility, role or selected record clears earlier results. Task removal now asks for a separate confirmation naming the saved task; Cancel keeps unfinished edits. Back from a grow's task queue returns to that grow, and grow-detail Back opens the grow list. Grow-launched Plants, Journal, Inventory and SOP Library also return to the source grow; SOP journal evidence returns to its run. Inventory and SOP Library remain Facility-wide. Inventory and SOP-run lists now distinguish unavailable reads from empty records, provide Retry, label retained snapshots after refresh failures and preserve inventory search. SOP detail no longer invents an Active run after a failed read. Retry preserves unfinished step input; stale records block edits, and confirmed saves report separately when their follow-up read fails. Inventory detail now offers Retry without falsely reporting missing or zero stock, preserves unfinished input, and coordinates saves, movements, lot creation and removal. Removal names the saved item and asks for confirmation; archived history stays readable. SOP comparison now offers Retry, preserves same-context choices, blocks stale comparisons and shows results only after both distinct saved runs are readable. Grow summaries show saved room names and readable dates, distinguish creation from start dates, and keep missing information explicit. Existing layout and permissions remain unchanged; these checks do not complete the broader Facility-role review. SOP Library and Start Run now offer Refresh/Retry, preserve unfinished input after a failed read, and pause record actions until current templates are readable. Confirmed saves have separate refresh-failure feedback; account or Facility changes discard old drafts and late results. Compliance overview now keeps unread counts unknown, offers Retry without clearing unfinished input, labels previously loaded records, and coordinates refresh with record changes. Existing role permissions and export rules are unchanged. Reports now retain labeled summaries after failed refreshes and offer Retry. Report and export results are checked against the selected Facility; changing account or Facility discards older results and pending downloads. Existing export permissions and packet contents remain unchanged."
      },
      {
        id: "video-library-readiness",
        title: "Clearer video library and detail recovery",
        date: "October 5, 2026",
        dateLabel: "Released",
        summary:
          "Video libraries, individual videos and discussions now offer Retry when reads fail, without claiming zero storage or empty results. Account/workspace or video changes clear earlier content and unfinished forms; late responses cannot replace current results. Same-context retries preserve unfinished drafts. Signed-out viewers can choose Sign in to join the discussion and return to that video after successful login. Signing in does not post a comment or change who can access the video. Upload, publication, sharing and access rules remain unchanged."
      },
      {
        id: "forum-share-readiness",
        title: "Clearer discussions and accessible grow-interest controls",
        date: "October 5, 2026",
        dateLabel: "Released",
        summary:
          "Forum pages wait for account access to finish loading instead of briefly showing access denied. Discussion and comment reads now recover separately with Retry; a failed comments request no longer hides a readable post or claims there are no comments. Same-discussion recovery preserves unfinished replies, while changing discussions clears prior content. Copy Link, Copy Post and recipient paths remain checked; privacy rules and layout stay unchanged. X share text now fits the standard post limit, keeping the complete preview link and prioritizing the title and price before a shorter description. Full Copy Post text and saved content are unchanged. A synthetic staging discussion also opened Facebook's actual composer with its correct preview link and title; the composer was closed without posting. Reddit's desktop handoff opened the exact synthetic title and preview link without posting. At the October 5 checkpoint, Bluesky and LinkedIn reached only their sign-in screens. Later signed-in composer checks are recorded in the October 21 sharing update. This is not a claim about every social platform or phone share sheet. Shared Forum posting controls now follow your individual access, independently of the selected Facility subscription. Switching accounts or workspaces rechecks that access. Facility operational permissions and server posting rules are unchanged. Grow-interest choices now expose checked and expanded states to browser accessibility tools. Space toggles a focused choice once without scrolling; mouse and Enter controls still work. Other selected interests and existing Save actions are unchanged."
      },
      {
        id: "live-directory-readiness",
        title: "Clearer Lives directory loading and recovery",
        date: "October 2, 2026",
        dateLabel: "Released",
        summary:
          "Session counts stay unknown until the directory loads successfully. Failed or unexpected responses offer Retry without losing your search or filter, and changing accounts clears earlier results. This read-only correction does not start broadcasts, publish sessions, follow hosts or change playback, capacity, payments or the layout."
      }
    ]
  },
  {
    id: "testing",
    title: "Updates in progress · Development and testing",
    description:
      "Work already underway. Existing features may be live; the improvements and checks below are not yet complete.",
    emptyMessage: "No additional updates are currently listed as in testing.",
    entries: [
      {
        id: "facility-records-manual-exports",
        title: "Facility records and manual file exports",
        date: "January 2, 2027",
        dateLabel: "In testing",
        summary:
          "On the website, you can record the date of a room move and correct selected rows in a Plants Location file. Maryland licensees still need to confirm room names and test the five pilot formats in their sandbox. These manual CSV downloads do not provide direct external-system submission."
      },
      {
        id: "offline-journal-drafts",
        title: "Keep journal drafts when you are offline",
        date: "December 16, 2026",
        dateLabel: "Development reviewed",
        summary:
          "We’re testing how Personal Journal text and photo drafts reopen after you reconnect on Android and iPhone. These phone features are not released."
      },
      {
        id: "account-deletion-follow-up",
        title: "Clearer account-deletion handling and notices",
        date: "December 5, 2026",
        dateLabel: "Development reviewed",
        summary:
          "Account-deletion changes are being reviewed so requests, retained records and customer notices stay consistent. This update is not released; existing legal holds and required records remain protected."
      },
      {
        id: "course-gifting",
        title: "Gift a course",
        date: "October 30, 2026",
        dateLabel: "Development reviewed",
        summary:
          "Course gifting is implemented behind disabled production controls. Synthetic staging checks covered payment, invitation, claim, refund/dispute handling, unpaid checkout cancellation and expired-link renewal, including the original seven-day journey and restored test fixtures. Remaining launch work concerns applicable seller/policy/disposition requirements, a legitimate positive support case and reviewed activation. It is not available to customers yet. Existing subscription gifting remains separate."
      },
      {
        id: "recovery-release",
        title: "Recovery improvements: tested, not yet released",
        date: "September 22, 2026",
        dateLabel: "Progress reviewed",
        summary:
          "The recovery improvements have passed automated checks and staging verification. Production integration, a fresh backup and isolated restore check, and release verification remain unfinished. Staging success is not a live release; completed tests are not being listed as unfinished features."
      },
      {
        id: "timeline-improvements",
        title: "Other date issues and sharing from a phone",
        date: "January 1, 2027",
        dateLabel: "Progress reviewed",
        summary:
          "On the website, the start date for a new Facility grow defaults to today in your time zone. Personal Environment Review uses your local date for the Journal entry and the next day for the all-day task. In Android and iPhone simulator tests, a receiving app opened both PDF and CSV files after a five-second wait. The dates and file contents matched. After an interrupted share, the test app removed its temporary copy about a minute after restart. We still need to verify sharing in both mobile releases. We’re also investigating other reported date mismatches."
      },
      {
        id: "final-web-acceptance",
        title: "Website review and mobile checks",
        date: "December 16, 2026",
        dateLabel: "Progress reviewed",
        summary:
          "The website review covered navigation, accessibility and role-specific screens. Those checks are complete. We still need to verify permissions, sharing and offline drafts on Android and iPhone before store submission."
      }
    ]
  },
  {
    id: "planned",
    title: "Future updates · Planned",
    description: "Planned work, not a promise of a release date. Priorities may change.",
    emptyMessage: "No planned updates are currently listed.",
    entries: [
      {
        id: "store-discovery-review",
        title: "Further storefront experience improvements",
        date: "December 16, 2026",
        dateLabel: "Plan reviewed",
        summary:
          "A broader storefront layout review is planned for later. The existing product-line picker and campaign guidance are already available on the website."
      }
    ]
  },
  {
    id: "lives-planned",
    title: "Lives · Development and later roadmap",
    description:
      "Guest/backstage development is underway. Guest tools are not available to customers yet. Live hosting and replay remain available.",
    emptyMessage: "No later Live enhancements are currently listed.",
    entries: [
      {
        id: "live-native-backstage",
        title: "Join a Live and wait backstage inside GrowPath",
        date: "December 16, 2026",
        dateLabel: "Development reviewed",
        summary:
          "Backstage is in testing and unavailable to customers. Joining the guest queue worked in a rehearsal. Guest audio, video, session cleanup, physical-device and six-person checks are still pending."
      },
      {
        id: "live-host-safety",
        title: "Guest safety and easier show production",
        date: "October 30, 2026",
        dateLabel: "Development reviewed",
        summary:
          "Private preview, producer screening, host talkback, resource limits and cleanup/recovery controls have focused local verification. Provider cleanup and the remaining joined-media checks must pass before these controls are released. Future moderation, emergency fallback and actual device acceptance retain their separately reviewed scope."
      },
      {
        id: "live-creator-growth",
        title: "Creator showcases, audience return and sharing",
        date: "January 1, 2027",
        dateLabel: "Website improvements",
        summary:
          "On the website, refresh Lives or your inbox, copy a public session link and return to that show after signing in. If an RSVP is uncertain, check its status before trying again. You can save a separate Personal task with a one-hour inbox reminder and retry opening a replay. Guest tools, phone invitations and Live alert delivery still need testing."
      }
    ]
  },
  {
    id: "paused",
    title: "On pause",
    description: "Previously announced work outside the current roadmap.",
    emptyMessage: "No updates are on pause.",
    entries: [
      {
        id: "live-creator-tips",
        title: "Support a Live host",
        date: "January 1, 2027",
        dateLabel: "Removed from the roadmap",
        summary:
          "We’ve dropped plans for Live host tips. You can still follow hosts and join the conversation when chat is open."
      }
    ]
  }
];
