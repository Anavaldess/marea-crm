-- Patch 001 · faster contact_profile view
-- The first version of the view computed every derived attribute with a sub-query per contact.
-- On Supabase's small free server that made every page that reads the view hang.
-- This version reads the interaction table once, grouped per contact. Same columns, same results.
-- Run it once in the Supabase SQL Editor. It does not touch any data.

-- 1) stop any slow queries still running from the old view
select pg_terminate_backend(pid) from pg_stat_activity
where datname = current_database() and pid <> pg_backend_pid() and state = 'active' and query ilike '%contact_profile%';

-- 2) replace the view
create or replace view contact_profile with (security_invoker = true) as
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


-- 3) fresh statistics for the query planner
analyze;
