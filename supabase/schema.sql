-- Marea Surf School · CRM schema
-- Run once in the Supabase SQL Editor (or with psql). Safe to re-run: it drops and recreates everything.
--
-- Four kinds of table:
--   1. The person ............ contact (+ contact_identifier: every email/phone/card we have seen for them)
--   2. Things that happen .... interaction, consent_event
--   3. Raw sources ........... source_app, source_shop, source_courses (untouched, every column is text)
--      + link table .......... contact_source_link (which source row became which person, and by which rule)
--   4. Governance ............ match_review (pass-4 queue), contact_merge (merge trail), resolution_run, segment

drop view  if exists contact_profile cascade;
drop table if exists segment, resolution_run, contact_merge, match_review, consent_event, interaction,
                     contact_source_link, contact_identifier, contact,
                     source_app, source_shop, source_courses, crm_settings cascade;

-- ---------------------------------------------------------------------------
-- Settings. The dataset is a snapshot, so recency is measured against a fixed
-- "as of" date. That keeps every number in the README reproducible.
-- ---------------------------------------------------------------------------
create table crm_settings (
  key   text primary key,
  value text not null
);
insert into crm_settings values ('as_of_date', '2026-12-15');

-- ---------------------------------------------------------------------------
-- RAW SOURCES. Exactly as exported. Every column is text on purpose: we never
-- clean data in place, we clean it on the way into the golden record.
-- raw_id is our own row number (exports contain exact duplicates, so the
-- source's own id is not unique).
-- ---------------------------------------------------------------------------

-- 1) Booking app (lessons, bonos, Surf Club, online shop): one row per app event
create table source_app (
  raw_id          bigserial primary key,
  app_event_id    text,
  app_user_id     text,
  full_name       text,
  email           text,
  phone           text,
  birth_date      text,   -- yyyy-mm-dd
  event_type      text,   -- account_created | lesson | single_lesson | bono10_purchase | surf_club_month | shop_order
  product         text,
  event_at        text,   -- yyyy-mm-dd hh:mm
  price_eur       text,
  marketing_opt_in text,  -- true | false (state of the checkbox at the time of the event)
  loaded_at       timestamptz default now()
);

-- 2) Beach hut till (board rental, surf shop, bar), loyalty card. NO EMAIL in this source.
create table source_shop (
  raw_id       bigserial primary key,
  ticket_id    text,
  card_number  text,
  holder_name  text,
  card_phone   text,      -- phone given when the card was issued; blank if never registered
  sold_at      text,      -- dd/mm/yyyy hh:mm
  item         text,
  category     text,      -- drinks | food | gear | rental
  amount_eur   text,
  loaded_at    timestamptz default now()
);

-- 3) Website forms: courses, trial requests, birthday parties
create table source_courses (
  raw_id             bigserial primary key,
  signup_id          text,
  full_name          text,
  email              text,
  mobile             text,
  birth_date         text,  -- dd/mm/yyyy (insurance requires it)
  city               text,
  form               text,  -- course | trial_request | birthday_party
  course             text,
  level              text,  -- beginner | intermediate | advanced
  signed_up_on       text,  -- dd/mm/yyyy
  price_eur          text,
  consent_newsletter text,  -- si | no
  consent_whatsapp   text,  -- si | no
  loaded_at          timestamptz default now()
);

-- ---------------------------------------------------------------------------
-- THE PERSON. contact_id is minted here and belongs to no source system.
-- Email/phone are attributes used to FIND someone, never the primary key.
-- ---------------------------------------------------------------------------
create table contact (
  contact_id      bigserial primary key,
  email_norm      text,              -- primary email (first one seen); all of them live in contact_identifier
  phone_norm      text,              -- primary phone, +34XXXXXXXXX
  first_name      text,
  last_name       text,
  name_key        text,              -- normalised "first-name first-surname", for pass 4 comparison only
  birth_date      date,
  city            text,
  surf_level  text,              -- business layer: latest level declared in a course form
  lifecycle_stage text not null default 'prospect',  -- derived, refreshed by the resolution routine
  merged_into     bigint references contact(contact_id),  -- not null = dead identifier, points at the survivor
  created_at      timestamptz not null default now()
);
create index on contact (merged_into);

-- Every matching key we have ever seen for a person. One person can have three emails.
create table contact_identifier (
  contact_id  bigint not null references contact(contact_id),
  kind        text   not null check (kind in ('email','phone','card','app_user')),
  value_norm  text   not null,
  source_name text   not null,
  first_seen  timestamptz not null default now(),
  primary key (kind, value_norm, contact_id)
);
-- An email can only ever belong to one live person.
create unique index contact_identifier_email_unique on contact_identifier (value_norm) where kind = 'email';

-- ---------------------------------------------------------------------------
-- LINK TABLE. The join between a source row and a person is a decision, so it is recorded.
-- ---------------------------------------------------------------------------
create table contact_source_link (
  link_id        bigserial primary key,
  contact_id     bigint not null references contact(contact_id),
  source_name    text   not null check (source_name in ('app','shop','courses')),
  source_row_id  bigint not null,            -- raw_id in the source table
  match_method   text   not null,            -- email_exact | phone_exact | card_exact | new_contact
  match_pass     int    not null,
  match_score    numeric not null,
  flagged        boolean not null default false,   -- true when the contact was produced by a pass-3 merge
  original_contact_id bigint not null,       -- contact it was first linked to (lets a merge be undone)
  run_id         bigint,
  created_at     timestamptz not null default now(),
  unique (source_name, source_row_id)        -- a source row resolves to at most one contact
);
create index on contact_source_link (contact_id);

-- Pass 4: same name + same birth date, nothing else in common. Queued, NEVER merged automatically.
create table match_review (
  review_id     bigserial primary key,
  contact_id_a  bigint not null references contact(contact_id),
  contact_id_b  bigint not null references contact(contact_id),
  reason        text   not null,
  match_score   numeric not null,
  status        text   not null default 'pending',  -- pending | merged | rejected
  created_at    timestamptz not null default now(),
  unique (contact_id_a, contact_id_b)
);

-- Merge trail. The losing id survives in contact with merged_into set.
create table contact_merge (
  merge_id      bigserial primary key,
  survivor_id   bigint not null references contact(contact_id),
  loser_id      bigint not null references contact(contact_id),
  match_pass    int    not null,
  reason        text   not null,
  shared_value  text,
  run_id        bigint,
  merged_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- THINGS THAT HAPPEN
-- ---------------------------------------------------------------------------
create table interaction (
  interaction_id bigserial primary key,
  contact_id     bigint not null references contact(contact_id),
  occurred_at    timestamptz not null,
  type           text not null,   -- lesson | single_lesson | bono10_purchase | surf_club_month | shop_order
                                  -- shop_purchase | course_signup | trial_request | birthday_party | account_created
  category       text,            -- surfing | drinks | food | gear | rental | course | party | signup
  detail         text,
  amount_eur     numeric,
  channel        text not null,   -- app | shop | web
  source_name    text not null,
  source_key     text not null,   -- the source's own id (ticket, event, signup). Unique so exact duplicate rows count once
  unique (source_name, source_key)
);
create index on interaction (contact_id, occurred_at desc);

create table consent_event (
  consent_id   bigserial primary key,
  contact_id   bigint not null references contact(contact_id),
  channel      text not null check (channel in ('email','whatsapp')),
  granted      boolean not null,
  captured_at  timestamptz not null,
  source_name  text not null,
  source_key   text not null,
  unique (source_name, source_key, channel)
);
create index on consent_event (contact_id, channel, captured_at desc);

create table resolution_run (
  run_id       bigserial primary key,
  started_at   timestamptz not null default now(),
  rows_in      int not null default 0,
  counts       jsonb not null default '{}'::jsonb
);

-- A segment is a saved DEFINITION (criteria as JSON), never a saved list of rows.
create table segment (
  segment_id  bigserial primary key,
  name        text not null,
  purpose     text,
  definition  jsonb not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Accent-insensitive search helper (avoids depending on the unaccent extension)
create or replace function unaccent_simple(t text) returns text language sql immutable as
$$ select translate(t, 'áéíóúàèìòùÁÉÍÓÚÀÈÌÒÙñÑüÜçÇ', 'aeiouaeiouAEIOUAEIOUnNuUcC') $$;

-- ---------------------------------------------------------------------------
-- DERIVED ATTRIBUTES. Computed from interactions and consent, never typed in.
-- Only live contacts (merged_into is null).
-- ---------------------------------------------------------------------------
create view contact_profile with (security_invoker = true) as
with asof as (
  select (value)::date as d from crm_settings where key = 'as_of_date'
),
-- one pass over interaction, grouped per contact (no per-contact subqueries: fast on a small database server)
i as (
  select contact_id,
    min(occurred_at) filter (where type in ('lesson','single_lesson'))                         as first_lesson,
    max(occurred_at) filter (where type in ('lesson','single_lesson'))                         as last_lesson,
    count(*)         filter (where type in ('lesson','single_lesson'))                         as lessons_total,
    count(*)         filter (where type in ('lesson','single_lesson') and occurred_at >= (select d from asof) - interval '90 days') as lessons_90d,
    max(occurred_at)                                                                           as last_interaction,
    min(occurred_at) filter (where type not in ('account_created','trial_request'))            as first_purchase,
    max(occurred_at) filter (where type not in ('account_created','trial_request'))            as last_purchase,
    coalesce(sum(amount_eur), 0)                                                               as spend_total,
    coalesce(sum(amount_eur) filter (where occurred_at >= (select d from asof) - interval '365 days'), 0) as spend_12m,
    count(*) filter (where type = 'bono10_purchase') * 10
      - count(*) filter (where type = 'lesson' and detail = 'bono10')                          as bono_sessions_left,
    count(*) filter (where type = 'bono10_purchase')                                           as bono_purchases,
    max(occurred_at) filter (where type = 'surf_club_month')                                   as last_membership,
    count(*) filter (where category in ('drinks','food'))                                      as bar_purchases,
    count(*) filter (where category = 'gear')                                                  as gear_purchases,
    count(*) filter (where category = 'course')                                                as courses_taken,
    count(*) filter (where amount_eur > 0)                                                     as paid_interactions
  from interaction
  group by contact_id
),
dow as (   -- most frequent weekday of their lessons (ties: earliest day)
  select distinct on (contact_id) contact_id, isodow as preferred_isodow
  from (select contact_id, extract(isodow from occurred_at at time zone 'Europe/Madrid')::int as isodow, count(*) n
        from interaction where type in ('lesson','single_lesson') group by 1, 2) x
  order by contact_id, n desc, isodow
),
tod as (   -- most frequent time of day of their lessons
  select distinct on (contact_id) contact_id, band as preferred_time
  from (select contact_id,
               case when extract(hour from occurred_at at time zone 'Europe/Madrid') < 12 then 'morning'
                    when extract(hour from occurred_at at time zone 'Europe/Madrid') < 17 then 'midday' else 'evening' end as band,
               count(*) n
        from interaction where type in ('lesson','single_lesson') group by 1, 2) x
  order by contact_id, n desc, band
),
acq as (   -- the system that first told us about them
  select distinct on (contact_id) contact_id, source_name as acquired_via
  from contact_source_link order by contact_id, link_id
),
agg as (
  select c.contact_id,
    i.first_lesson, i.last_lesson, coalesce(i.lessons_total, 0) as lessons_total, coalesce(i.lessons_90d, 0) as lessons_90d,
    i.last_interaction, i.first_purchase, i.last_purchase,
    coalesce(i.spend_total, 0) as spend_total, coalesce(i.spend_12m, 0) as spend_12m,
    coalesce(i.bono_sessions_left, 0) as bono_sessions_left, coalesce(i.bono_purchases, 0) as bono_purchases, i.last_membership,
    coalesce(i.bar_purchases, 0) as bar_purchases, coalesce(i.gear_purchases, 0) as gear_purchases,
    coalesce(i.courses_taken, 0) as courses_taken, coalesce(i.paid_interactions, 0) as paid_interactions,
    dow.preferred_isodow, tod.preferred_time, acq.acquired_via
  from contact c
  left join i   on i.contact_id = c.contact_id
  left join dow on dow.contact_id = c.contact_id
  left join tod on tod.contact_id = c.contact_id
  left join acq on acq.contact_id = c.contact_id
  where c.merged_into is null
),
consent as (
  select contact_id, channel, granted, captured_at,
         row_number() over (partition by contact_id, channel order by captured_at desc, granted asc) as rn
  from consent_event
)
select
  c.contact_id, c.first_name, c.last_name, c.email_norm, c.phone_norm, c.city, c.birth_date, c.surf_level,
  a.first_lesson, a.last_lesson, a.lessons_total, a.lessons_90d, a.last_interaction,
  (asof.d - a.last_lesson::date)                       as days_since_last_lesson,
  (asof.d - a.first_lesson::date)                      as days_since_first_lesson,
  round(a.spend_total, 2)                             as spend_total,
  round(a.spend_12m, 2)                               as spend_12m,
  (a.bono_purchases > 0)                              as bono_buyer,
  greatest(a.bono_sessions_left, 0)                   as bono_sessions_left,
  (a.last_membership is not null and a.last_membership >= asof.d - interval '31 days') as is_member,
  a.bar_purchases, a.gear_purchases, a.courses_taken, a.paid_interactions,
  a.preferred_isodow, a.preferred_time, a.acquired_via,
  ntile(10) over (order by a.spend_12m desc, c.contact_id) as value_decile,   -- 1 = top 10% by 12-month spend
  -- lifecycle: derived, never typed
  -- lifecycle: derived, never typed. A customer is anyone who has paid us (lessons, rental, bar, course, party);
  -- a prospect is someone we know (app account, trial request) who never has.
  a.first_purchase, a.last_purchase,
  (asof.d - a.last_purchase::date)                    as days_since_last_purchase,
  case
    when a.last_purchase is null then 'prospect'
    when asof.d - a.last_purchase::date > 90 then 'lapsed'
    when asof.d - a.first_purchase::date <= 60 then 'new'
    else 'regular'
  end as lifecycle_stage,
  -- consent: the most recent event per channel wins; on a tie, the refusal wins; no event = no consent
  coalesce(ce.granted, false) as consent_email,
  ce.captured_at               as consent_email_date,
  coalesce(cw.granted, false) as consent_whatsapp,
  cw.captured_at               as consent_whatsapp_date,
  -- reachability = permission AND a usable address on that channel
  (coalesce(ce.granted, false) and c.email_norm is not null) as reachable_email,
  (coalesce(cw.granted, false) and c.phone_norm is not null) as reachable_whatsapp
from contact c
join agg a on a.contact_id = c.contact_id
cross join asof
left join consent ce on ce.contact_id = c.contact_id and ce.channel = 'email'    and ce.rn = 1
left join consent cw on cw.contact_id = c.contact_id and cw.channel = 'whatsapp' and cw.rn = 1
where c.merged_into is null;

-- ---------------------------------------------------------------------------
-- Security. The app talks to Postgres from the server only (DATABASE_URL), so it
-- bypasses RLS. Enabling RLS with no policies closes Supabase's public REST API
-- (anon key) on every table: nobody can read or write through it.
-- ---------------------------------------------------------------------------
alter table crm_settings        enable row level security;
alter table source_app          enable row level security;
alter table source_shop         enable row level security;
alter table source_courses      enable row level security;
alter table contact             enable row level security;
alter table contact_identifier  enable row level security;
alter table contact_source_link enable row level security;
alter table match_review        enable row level security;
alter table contact_merge       enable row level security;
alter table interaction         enable row level security;
alter table consent_event       enable row level security;
alter table resolution_run      enable row level security;
alter table segment             enable row level security;

-- ---------------------------------------------------------------------------
-- Saved segments (definitions only). Opening one re-runs it.
-- ---------------------------------------------------------------------------
insert into segment (name, purpose, definition) values
 ('Bono almost used up',
  'Replenishment: a 10-lesson bono with 2 or fewer lessons left and recent activity. Remind them to renew before the last session, the easiest revenue in the CRM.',
  '{"channel":"email","bonoSessionsLeftMax":2,"lastPurchaseWithinDays":30}'),
 ('First lesson, no second',
  'Onboarding (journey trigger): took exactly one lesson, 14-60 days ago. The second lesson is where the relationship starts. 10% control group.',
  '{"channel":"email","lessonsMax":1,"firstLessonOlderThanDays":14,"firstLessonWithinDays":60,"controlGroupPct":10}'),
 ('Top 10% by value',
  'No discount: first call for the dawn-patrol sessions when the forecast is good. Costs nothing and protects margin.',
  '{"channel":"email","topDecileOnly":true}'),
 ('Lapsed 3-9 months',
  'Reactivation: consented, no purchase for 90-270 days. One message, then suppress whoever ignores it.',
  '{"channel":"email","lastPurchaseOlderThanDays":90,"lastPurchaseWithinDays":270}');
