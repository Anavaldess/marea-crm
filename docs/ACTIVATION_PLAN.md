# Activation plan · Bloque Boulder Club

All counts are live in the app (Segments page) and are shown here as of the 15 Dec 2026 snapshot. Every audience is limited, inside the query and not in the interface, to contacts whose latest consent on the channel is "granted" and who have a usable address on it.

## Segment 1 · Bono almost used up (replenishment)

- **Data condition:** bought a 10-session bono, has 2 or fewer sessions left, and paid for something in the last 30 days (still active).
- **Rule (JSON):** `{"channel":"email","bonoSessionsLeftMax":2,"lastPurchaseWithinDays":30}`
- **Audience now:** 10 contacts.
- **Action:** an email before the last session: "2 sessions left on your bono, renew it at the desk or in the app". No discount: they were going to buy anyway, so the message is about timing, not price.
- **How we would know it worked:** renewal rate within 14 days of the bono running out, compared with bono holders in the same situation before the message existed.

## Segment 2 · Top 10% by value (no discount)

- **Data condition:** in the top decile by 12-month spend (≥ about €500).
- **Rule:** `{"channel":"email","topDecileOnly":true}`
- **Audience now:** 31 contacts.
- **Action:** early access to the new problems the day after each wall reset (a 2-hour slot before it opens to everyone). It costs nothing and protects margin; these people do not need a discount.
- **How we would know it worked:** retention of the top decile over the next 6 months vs the previous 6 months.

(Also live in the app: *Lapsed 3–9 months* for reactivation, 39 contacts, and from the builder's presets *Prospects who never paid*, *Regulars who never bought gear* and *Re-permission* for consent older than 18 months.)

## Journey trigger · First visit, no second (onboarding)

The second visit is where a climber's relationship with the gym starts; most day-pass visitors never come back.

| | |
|---|---|
| **Event that starts it** | A contact's first paid climbing visit (first `day_pass` or `checkin` interaction). |
| **Who enters** | 14 days after that first visit, contacts with exactly one climbing visit, consented and reachable by email. Live segment: `{"channel":"email","climbingVisitsMax":1,"firstVisitOlderThanDays":14,"firstVisitWithinDays":60,"controlGroupPct":10}` → **11 in the audience + 2 in the control group** right now. |
| **Who is excluded** | Anyone who has come back (2+ visits), anyone without email consent (by construction), active members, and anyone whose first visit was more than 60 days ago (that is reactivation, not onboarding). |
| **The messages** | Day 14: "How was your first session?" plus the two beginner-friendly circuits on the wall this month and the intro course dates. Day 28, only if still one visit: an invitation to the Thursday beginners' social. Then stop. |
| **Control group** | 10% of entrants, chosen by a hash of `contact_id`, so the same people are always held out. They get nothing and are not in the CSV export. |
| **Success metric** | % with a second visit within 30 days of entering, treatment vs control. If treatment is not clearly above control after ~3 months of entrants, stop the journey. |

## Export

The CSV for any segment contains three columns: `contact_id`, `first_name`, and either `email` or `phone`. No birth date, city, spend or history: the email tool needs an address and a name to say hello; everything else would be data leaving the CRM for no reason. The control group is excluded from the file.
