# Marea CRM · one record per surfer

**Live:** `https://<your-project>.vercel.app` · **Business:** Marea Surf School, a (fictional) surf school on Somo beach, Cantabria · **All data is invented.**

## The business and its problem

Marea's surfers come back week after week, but each session leaves a trace in a different system. The **booking app** knows who books a lesson, who buys a 10-lesson bono and who pays the monthly Surf Club fee. The **beach-hut till**, where boards are rented and drinks are sold, knows a loyalty-card number and, sometimes, a phone, but never an email. The **website forms** know who signed up for a course or a weekend surf camp, who asked for a free trial lesson and who booked a kid's birthday on the beach. None of them share an identifier, so the school believes it has **680 customers** when it has **473 people**. Today it cannot remind a surfer that their bono is about to run out, cannot tell whether the beginners' course turns people into regulars, cannot see that 40 of the 139 people who buy drinks or food at the hut have never taken a lesson, and cannot say who it is legally allowed to email, because the app's opt-out and the course form's newsletter box live in different places. Without one record per person, every campaign is a guess and every count is inflated.

## What the CRM does

| Screen | What it answers |
|---|---|
| **Contacts** | Who is this person? Search by name, email, phone or id; consent shown as a state on every row. |
| **Contact detail** | Everything about one surfer: golden record, derived attributes, the raw rows from all three systems that were resolved into them (and by which rule), one timeline, consent history. |
| **Segments** | Audiences as rules with a live count. Saved as a definition, never as a list. CSV export with three columns only. |
| **Data quality** | Six numbers, each with its denominator and the SQL behind it. |
| **Identity rule** | The rule, the count per pass, every flagged merge and the review queue. |
| **Data model** | Tables, keys and relationships, with live row counts. |

## The model in one picture

```mermaid
erDiagram
  source_app ||--o| contact_source_link : "resolved by"
  source_shop ||--o| contact_source_link : "resolved by"
  source_courses ||--o| contact_source_link : "resolved by"
  contact ||--o{ contact_source_link : "has"
  contact ||--o{ contact_identifier : "is found by"
  contact ||--o{ interaction : "did"
  contact ||--o{ consent_event : "gave / withdrew"
  contact |o--o| contact : "merged_into"
```

Details: [docs/DATA_MODEL.md](docs/DATA_MODEL.md).

## The identity rule in five lines

1. **Same email** (trimmed, lowercased; Gmail dots and +tags removed) → same person. *6,320 rows.*
2. **No email, same phone** (normalised to +34…) **or same beach-hut loyalty card** → same person. *1,390 rows.*
3. **Same phone on two contacts with different emails** → merge into the older id and **flag** for review. *15 merges: 12 second booking-app accounts (right), 3 families sharing a phone (wrong, and flagged so a human can undo them).*
4. **Same name and birth date, nothing else in common** → **never merged**, queued for a human. *8 pairs.*
5. **Nothing matched** → becomes its own contact, and is counted. *51 rows.*

Every person gets a `contact_id` minted by the CRM. Email, phone and card are ways to *find* someone, never their primary key. A merged id is never deleted: it points at the survivor.

**Checked against the truth.** Because the data is synthetic, the generator also wrote down who each row really is (`data/ground_truth.json`). `npm run check:truth` compares: 458 real people → 473 contacts. The gap is exactly what was injected: +10 surfers whose beach-hut card was never registered (no phone, nothing to match on), +8 people who signed up for a course with a work email and a new phone (all 8 are waiting in the review queue), −3 family pairs wrongly merged by pass 3 (all flagged on the Identity page).

## The six quality numbers (snapshot 15 Dec 2026)

| Number | Figure | Of | Share |
|---|---:|---:|---:|
| Contacts with a usable email | 422 | 473 contacts | 89.2% |
| Contacts with marketing consent (email or WhatsApp) | 282 | 473 contacts | 59.6% |
| Duplicate customer records found and merged | 207 | 680 records in the three systems | 30.4% |
| Source rows we could only resolve to themselves (pass 5, or waiting in the review queue) | 985 | 7,761 rows | 12.7% |
| Contacts with no interaction in 24 months | 0 | 473 contacts | 0.0% (sources start Jan 2025) |
| Contacts reachable on no channel | 193 | 473 contacts | 40.8% |

**What the business should do about it:** 41% of the base can't be contacted at all. Of those 193, 129 are booking-app users we have an email for but who never ticked the marketing box, and 40 are known only through a beach-hut card (no email at all). Two cheap fixes: ask for consent again at the moment of value in the app (right after a bono purchase, not at sign-up), and offer a free coffee at the hut for registering the card with an email and a consent tick (identity capture).

## Activation

Four live segments (bono almost used up, first lesson with no second, top 10% by value, lapsed 3–9 months) and one journey trigger (first-lesson onboarding, with a 10% control group). See [docs/ACTIVATION_PLAN.md](docs/ACTIVATION_PLAN.md).

## What I would build next

1. Buttons on the review queue to merge or reject a pair, and an "undo merge" for flagged pass-3 merges (the data both need, `original_contact_id` and `contact_merge`, is already stored).
2. Household as a level above the person, so families sharing a phone, and parents booking for kids, are modelled instead of merged.
3. Identity capture at the beach hut, so the 22 anonymous loyalty cards become reachable people.
4. Seasonality: a surfer who only comes in summer is not "lapsed" in February. Lifecycle should compare against their own season.

## Hand-in documents

- [docs/DATA_MODEL.md](docs/DATA_MODEL.md): tables, keys, relationships, the identity rule and its counts
- [docs/ACTIVATION_PLAN.md](docs/ACTIVATION_PLAN.md): two segments and one trigger, specified
- [docs/AI_LOG.md](docs/AI_LOG.md): what the AI got right, what it got confidently wrong, what was fixed by hand
- [docs/SETUP.md](docs/SETUP.md): how to run it locally and deploy it
- [docs/VIDEO_SCRIPT.md](docs/VIDEO_SCRIPT.md): the 3-minute video, scene by scene

## Tech

Next.js (App Router, TypeScript) · Tailwind CSS · Postgres on Supabase · deployed on Vercel. Schema in [`supabase/schema.sql`](supabase/schema.sql), resolution in [`lib/resolve.ts`](lib/resolve.ts), normalisation in [`lib/normalize.ts`](lib/normalize.ts) (with tests), segments in [`lib/segments.ts`](lib/segments.ts), quality SQL in [`lib/quality.ts`](lib/quality.ts).
