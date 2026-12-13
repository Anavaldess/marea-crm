# Activation plan · Marea Surf School

All counts are live in the app (Segments page) and are shown here as of the 15 Dec 2026 snapshot. Every audience is limited, inside the query and not in the interface, to contacts whose latest consent on the channel is "granted" and who have a usable address on it.

## Segment 1 · Bono almost used up (replenishment)

- **Data condition:** bought a 10-lesson bono, has 2 or fewer lessons left, and paid for something in the last 30 days (still active).
- **Rule (JSON):** `{"channel":"email","bonoSessionsLeftMax":2,"lastPurchaseWithinDays":30}`
- **Audience now:** 12 contacts.
- **Action:** an email before the last lesson: "2 lessons left on your bono, renew it in the app or at the hut". No discount: they were going to buy anyway, so the message is about timing, not price.
- **How we would know it worked:** renewal rate within 14 days of the bono running out, compared with bono holders in the same situation before the message existed.

## Segment 2 · Top 10% by value (no discount)

- **Data condition:** in the top decile by 12-month spend (≥ about €780).
- **Rule:** `{"channel":"email","topDecileOnly":true}`
- **Audience now:** 29 contacts.
- **Action:** first call for the dawn-patrol sessions when the forecast is good (a message the evening before, 12 hours before everyone else). It costs nothing and protects margin; these people do not need a discount.
- **How we would know it worked:** retention of the top decile over the next 6 months vs the previous 6 months.

(Also live in the app: *Lapsed 3–9 months* for reactivation, 39 contacts, and from the builder's presets *Prospects who never paid*, *Regulars who never bought gear* and *Re-permission* for consent older than 18 months.)

## Journey trigger · First lesson, no second (onboarding)

The second lesson is where a surfer's relationship with the school starts; most people who try one lesson on holiday never come back.

| | |
|---|---|
| **Event that starts it** | A contact's first paid surf lesson (first `single_lesson` or `lesson` interaction). |
| **Who enters** | 14 days after that first lesson, contacts with exactly one lesson, consented and reachable by email. Live segment: `{"channel":"email","lessonsMax":1,"firstLessonOlderThanDays":14,"firstLessonWithinDays":60,"controlGroupPct":10}` → **10 in the audience + 2 in the control group** right now. |
| **Who is excluded** | Anyone who has come back (2+ lessons), anyone without email consent (by construction), Surf Club members, and anyone whose first lesson was more than 60 days ago (that is reactivation, not onboarding). |
| **The messages** | Day 14: "How was your first session?" plus the beginner groups for the next good swell and the dates of the 5-day beginners' course. Day 28, only if still one lesson: an invitation to the Saturday beginners' session with board and wetsuit included. Then stop. |
| **Control group** | 10% of entrants, chosen by a hash of `contact_id`, so the same people are always held out. They get nothing and are not in the CSV export. |
| **Success metric** | % with a second lesson within 30 days of entering, treatment vs control. If treatment is not clearly above control after ~3 months of entrants, stop the journey. |

## Export

The CSV for any segment contains three columns: `contact_id`, `first_name`, and either `email` or `phone`. No birth date, city, spend or history: the email tool needs an address and a name to say hello; everything else would be data leaving the CRM for no reason. The control group is excluded from the file.
