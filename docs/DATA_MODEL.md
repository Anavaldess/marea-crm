# Data model · Marea Surf School

**What is a customer for Marea?** One human being who takes a lesson, rents a board, has a drink at the beach hut, joins a camp or books a party, whether they have paid yet or not. Not a booking-app account (one person can have two), not a loyalty card, not a form submission. Prospects (signed up, never paid) live in the same table as customers and are told apart by a derived lifecycle stage.

## Diagram

```
 RAW SOURCES (untouched, all text)          LINK TABLE                          THE PERSON
 source_app      ──┐
 source_shop     ──┼──▶ contact_source_link ──── N : 1 ──▶ contact (contact_id minted here)
 source_courses  ──┘    (one row per source row)                │ 1
                                                                ├── N  contact_identifier  (every email / phone / card / app user id)
                                                                ├── N  interaction         (everything they did, from every source)
                                                                ├── N  consent_event       (every opt-in / opt-out, per channel)
                                                                └── merged_into ──▶ contact (a dead id points at its survivor)
 GOVERNANCE: contact_merge (merge trail) · match_review (pass-4 queue) · resolution_run (counts per run) · segment (rule as JSON)
 DERIVED:    contact_profile (view) — recency, frequency (lessons), value, bono balance, preferred day/time, lifecycle, consent, reachability
```

## Tables

| Table | One row is | Key | Important fields |
|---|---|---|---|
| `contact` | one person, customer or prospect | `contact_id` bigserial, **minted by the CRM** | email_norm, phone_norm, first/last name, name_key, birth_date, city, surf_level, lifecycle_stage (derived), merged_into |
| `contact_identifier` | one matching key seen for a person | (kind, value_norm, contact_id); an email can belong to only one live person | kind = email / phone / card / app_user, source_name |
| `source_app` | one booking-app event (lesson, bono, Surf Club fee, shop order), as exported | raw_id (our row number) | app_event_id, app_user_id, full_name, email, phone, birth_date, event_type, product, event_at (yyyy-mm-dd), price, marketing_opt_in |
| `source_shop` | one beach-hut till ticket (rental, shop, bar), as exported. **No email.** | raw_id | ticket_id, card_number, holder_name, card_phone, sold_at (dd/mm/yyyy), item, category, amount ("4,50") |
| `source_courses` | one web form submission (course, surf camp, trial lesson, birthday), as exported | raw_id | signup_id, full_name, email, mobile, birth_date, city, form, course, level, signed_up_on, consent_newsletter, consent_whatsapp |
| `contact_source_link` | one source row resolved into one person | link_id; **unique (source_name, source_row_id)** | contact_id, match_method, match_pass, match_score, flagged, original_contact_id |
| `interaction` | one thing that happened | interaction_id; unique (source_name, source_key) | contact_id, occurred_at, type, category, amount_eur, channel |
| `consent_event` | one consent given or withdrawn | consent_id | contact_id, channel (email / whatsapp), granted, captured_at, source |
| `contact_merge` | one merge | merge_id | survivor_id, loser_id, pass, reason, shared_value |
| `match_review` | one pair a human must decide on | review_id; unique pair | contact_id_a, contact_id_b, reason, status |
| `segment` | one audience **rule** | segment_id | name, purpose, definition (JSON) |

Why I added `contact_identifier` to the padel-club shape: in this data one surfer has two booking-app accounts with two emails. A single `email_norm` column on `contact` would lose the second one, and the next row arriving with it would create a duplicate.

Why raw tables keep every column as **text** and have their own `raw_id`: the beach-hut export contains exact duplicate lines (same ticket twice), so the source's own id is not unique, and we never clean data in place. The typed value stays in the source table; the clean value goes to the golden record.

## Relationships, in words

- One contact has many interactions, consent events, identifiers and source links. Each of those belongs to exactly one contact.
- One source row resolves to **at most one** contact (unique constraint on the link table).
- The source tables **never** point at a contact directly. They are joined only through the link table, because the join is a decision and decisions get recorded (method, pass, score).
- A merged contact is never deleted. `merged_into` points at the survivor; every list filters `merged_into is null`; opening the old id shows where it went.
- A segment points at no contact: it is a rule evaluated against `contact_profile` each time it is opened.

## The identity rule

Normalisation first (pure functions in `lib/normalize.ts`, they return null rather than guess):
email trimmed + lowercased, Gmail dots and +tags removed (Gmail only); phone to `+34XXXXXXXXX`; names without accents, case or extra spaces, and a "name" containing digits is not a name; dates in both formats to one type; "4,50" to 4.50.

| Pass | Rule | Confidence | Action | Result on this data |
|---|---|---|---|---|
| 1 | Same normalised email | High | Link automatically | 6,320 rows (437 of them minted a new contact) |
| 2 | No usable email → same normalised phone, or same beach-hut loyalty card | High | Link automatically | 1,390 rows (1,163 phone, 227 card) |
| 3 | Same phone on two live contacts with different emails | Medium | Merge into the older id, **flag** | 15 merges, 74 rows moved |
| 4 | Same first name + first surname + same birth date, no identifier in common | Low | **Do not merge**, queue | 8 pairs |
| 5 | Nothing matched | — | New contact, counted | 51 rows |

Of 7,761 source rows: 6,320 resolved on email, 1,390 on phone or card, 51 matched nothing; 15 contacts were merged on a shared phone and flagged; 8 pairs wait for review. 680 records across the three systems became 473 people.

Rules that keep it safe: passes run in order and a row resolved earlier is never reconsidered; every resolution writes a link row; pass 4 runs last so it also sees contacts pass 5 created; the routine is idempotent (it only reads rows with no link yet, every insert has a unique key), so a second run creates nothing.
