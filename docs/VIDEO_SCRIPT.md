# 3-minute video · script

**0:00–0:20 · Business and problem** (Overview page)
"Bloque is a bouldering gym. Its customers come every week, but each visit lands in a different system: the climbing app, the café till and the website forms. None of them share an id, so the gym thinks it has 676 customers when it has 473 people, and it can't say who it is allowed to email."

**0:20–1:10 · One contact, three sources** (Contacts → search "Elena Medina" → contact detail)
"This is Elena. The app knew her under two accounts with two emails; the café only knew a loyalty card and a phone typed three different ways. Here are the raw rows exactly as they arrived, and the rule that attached each one. One timeline, one consent history. Her old id still exists: if I open it, it points here."

**1:10–2:10 · The identity rule, from memory, code closed** (Identity page, but say it without reading)
"Five passes, strongest first. One: same email, after lowercasing and trimming. Two: no email, so same phone or same café card. Three: two contacts with the same phone and different emails, merge but flag. That caught 12 people with two app accounts, and 3 families who share a phone, which is wrong, and that's why it's flagged. Four: same name and birth date with nothing else in common: never merged automatically, it goes to a queue, because two people can share a name and a birthday and an automatic merge destroys data. Five: nothing matched, it becomes its own contact and I count it. The email is never the key: the CRM mints its own id."

**2:10–2:45 · One quality number** (Data quality page)
"40% of the base, 191 people, can't be contacted on any channel. 128 of them are app users who never ticked the box; 40 are known only by a café card. What the gym should do: ask for consent after a bono purchase, and offer a coffee to register the card with an email."

**2:45–3:00 · Segments** (Segments → Bono almost used up)
"A segment is a rule, not a list. I saved the definition; when I reopen it, it re-runs, and the count changes with the data. Non-consented people can't enter any audience: that filter is in the query, not a checkbox."
