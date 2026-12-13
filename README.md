# Bloque CRM · one record per climber

**Live:** `https://<your-project>.vercel.app` · **Business:** Bloque Boulder Club, a (fictional) bouldering gym in Madrid · **All data is invented.**

## The business and its problem

Bloque's customers come back every week, but each visit leaves a trace in a different system. The **climbing app** knows who scans in, who buys a 10-session bono and who pays the monthly fee. The **café and gear till** knows a loyalty-card number and, sometimes, a phone, but never an email. The **website forms** know who booked an intro course, a free trial class or a kid's birthday party. None of them share an identifier, so the gym believes it has **676 customers** when it has **473 people**. Today it cannot remind a climber that their bono is about to run out, cannot tell whether the intro course turns beginners into regulars, cannot see that 39 of the 140 people who buy coffee or food at the café have never climbed, and cannot say who it is legally allowed to email, because the app's opt-out and the course form's newsletter box live in different places. Without one record per person, every campaign is a guess and every count is inflated.

## What the CRM does

| Screen | What it answers |
|---|---|
| **Contacts** | Who is this person? Search by name, email, phone or id; consent shown as a state on every row. |
| **Contact detail** | Everything about one climber: golden record, derived attributes, the raw rows from all three systems that were resolved into them (and by which rule), one timeline, consent history. |
| **Segments** | Audiences as rules with a live count. Saved as a definition, never as a list. CSV export with three columns only. |
| **Data quality** | Six numbers, each with its denominator and the SQL behind it. |
| **Identity rule** | The rule, the count per pass, every flagged merge and the review queue. |

## The model in one picture

```mermaid
erDiagram
  source_app ||--o| contact_source_link : "resolved by"
  source_cafe ||--o| contact_source_link : "resolved by"
  source_courses ||--o| contact_source_link : "resolved by"
  contact ||--o{ contact_source_link : "has"
  contact ||--o{ contact_identifier : "is found by"
  contact ||--o{ interaction : "did"
  contact ||--o{ consent_event : "gave / withdrew"
  contact |o--o| contact : "merged_into"
```

Details: [docs/DATA_MODEL.md](docs/DATA_MODEL.md).

## The identity rule in five lines

1. **Same email** (trimmed, lowercased; Gmail dots and +tags removed) → same person. *6,268 rows.*
2. **No email, same phone** (normalised to +34…) **or same café loyalty card** → same person. *1,452 rows.*
3. **Same phone on two contacts with different emails** → merge into the older id and **flag** for review. *15 merges: 12 second app accounts (right), 3 families sharing a phone (wrong, and flagged so a human can undo them).*
4. **Same name and birth date, nothing else in common** → **never merged**, queued for a human. *7 pairs.*
5. **Nothing matched** → becomes its own contact, and is counted. *50 rows.*

Every person gets a `contact_id` minted by the CRM. Email, phone and card are ways to *find* someone, never their primary key. A merged id is never deleted: it points at the survivor.

**Checked against the truth.** Because the data is synthetic, the generator also wrote down who each row really is (`data/ground_truth.json`). `npm run check:truth` compares: 458 real people → 473 contacts. The 15-contact gap is exactly what was injected and is explained: 10 climbers whose café card was never registered (no phone, nothing to match on) and 8 people who signed up for a course with a work email and a new phone (7 of them are in the review queue; the 8th typed their phone number into the name field, so there is no name to compare), minus 3 family pairs wrongly merged by pass 3, all three flagged on the Identity page.

## The six quality numbers (snapshot 15 Dec 2026)

| Number | Figure | Of | Share |
|---|---:|---:|---:|
| Contacts with a usable email | 423 | 473 contacts | 89.4% |
| Contacts with marketing consent (email or WhatsApp) | 289 | 473 contacts | 61.1% |
| Duplicate customer records found and merged | 203 | 676 records in the three systems | 30.0% |
| Source rows we could only resolve to themselves (pass 5, or waiting in the review queue) | 982 | 7,770 rows | 12.6% |
| Contacts with no interaction in 24 months | 0 | 473 contacts | 0.0% (sources start Jan 2025) |
| Contacts reachable on no channel | 191 | 473 contacts | 40.4% |

**What the business should do about it:** 40% of the base can't be contacted at all. Of those 191, 128 are app users we have an email for but who never ticked the marketing box, and 40 are known only through a café card (no email at all). Two cheap fixes: ask for consent again at the moment of value in the app (after a bono purchase, not at sign-up), and offer a free coffee at the till for registering the card with an email and a consent tick (identity capture).

## Activation

Four live segments (bono almost used up, first visit with no second, top 10% by value, lapsed 3–9 months) and one journey trigger (first-visit onboarding, with a 10% control group). See [docs/ACTIVATION_PLAN.md](docs/ACTIVATION_PLAN.md).

## What I would build next

1. A button on the review queue to merge or reject a pair, and an "undo merge" for flagged pass-3 merges (the data needed for both, `original_contact_id` and `contact_merge`, is already stored).
2. Household as a level above the person, so families sharing a phone are modelled instead of merged.
3. Identity capture at the café till, so the 22 anonymous loyalty cards become reachable people.

## Hand-in documents

- [docs/DATA_MODEL.md](docs/DATA_MODEL.md): tables, keys, relationships, the identity rule and its counts
- [docs/ACTIVATION_PLAN.md](docs/ACTIVATION_PLAN.md): two segments and one trigger, specified
- [docs/AI_LOG.md](docs/AI_LOG.md): what the AI got right, what it got confidently wrong, what was fixed by hand
- [docs/SETUP.md](docs/SETUP.md): how to run it locally and deploy it

## Tech

Next.js (App Router, TypeScript) · Tailwind CSS · Postgres on Supabase · deployed on Vercel. Schema in [`supabase/schema.sql`](supabase/schema.sql), resolution in [`lib/resolve.ts`](lib/resolve.ts), normalisation in [`lib/normalize.ts`](lib/normalize.ts) (with tests), segments in [`lib/segments.ts`](lib/segments.ts), quality SQL in [`lib/quality.ts`](lib/quality.ts).
