# AI log

> **DRAFT — rewrite this in your own words before handing in.** The brief marks whether *you* were steering the AI.
> Below are the real things that happened while this project was built with an AI assistant (Claude). Keep the ones you can explain, add your own (prompts you tried, things you changed after reviewing), and say what you used the AI for.

**Tools used:** Claude (code generation, data generation, documentation drafts). Everything was reviewed against the data and the brief.

## What I asked for and got straight away
- The Next.js + Tailwind skeleton, the Postgres schema following the padel-club shape, and the pure normalisation functions with tests (email, Spanish phones, names, both date formats, decimal commas).
- A synthetic data generator with the defects specified up front, plus a ground-truth file saying which real (invented) person each row belongs to.

## What it got confidently wrong, and how it was caught
1. **Future dates in the "export".** The generator created some second app accounts *after* the export date (an "account created" on 6 Feb 2027 in a snapshot dated Dec 2026). Nothing failed; it only showed up when looking at one contact's timeline on screen. Fixed by clamping the second account to the person's activity window; checked afterwards that no interaction is later than 14 Dec 2026.
2. **A number in the business paragraph that the data did not support.** The first draft of the problem statement said "half of the café regulars have never climbed". Counting it: 39 of 140 (28%). The sentence now reads the number from the database instead of stating it.
3. **The lifecycle rule.** The first version defined "prospect" as "never climbed", which put 173 people (café regulars and course participants who had paid) into "prospect". A prospect is someone who has never *paid*; fixed in the view, prospects went from 173 to 65.

## What I wrote or fixed by hand / decided myself
- Pass order: a phone-only café ticket can match two contacts before pass 3 merges them. Rather than reordering the passes, pass 2 attaches to the lowest id, which is always the one pass 3 keeps as survivor, so the ticket never moves twice.
- Gmail dots and +tags are removed **only** for gmail.com/googlemail.com: other providers do not guarantee those variants reach the same inbox.
- Pass 4 never merges. One of the 8 people who signed up with a work email and a new phone typed their phone number into the name field, so even the review queue cannot see them (7 of 8 queued). That is the honest limit of the rule.
- Pass 3 is flagged, not trusted: 3 of its 15 merges are families sharing a phone. The Identity page shows both names side by side so a human can spot them.

## One thing I understand now that I did not before
The email is not the customer. In this data one person has two emails, two people share one phone, and 40 people have no email at all; any of those breaks a CRM keyed on email, and only a minted id plus a link table makes those decisions visible and reversible.
