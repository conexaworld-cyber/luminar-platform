-- Draft-only affiliate plan catalog and inactive, versioned action prices.
-- This migration does not create workspace entitlements, wallets or balances.
create table public.hub_plan_catalog (
  hub_key text not null check (hub_key in ('seller', 'affiliate')),
  plan_code text not null check (plan_code ~ '^[a-z][a-z0-9_-]{1,63}$'),
  display_name text not null check (pg_catalog.char_length(pg_catalog.btrim(display_name)) between 2 and 80),
  status text not null default 'draft' check (status in ('draft', 'published', 'retired')),
  monthly_credit_allowance bigint not null check (monthly_credit_allowance >= 0),
  included_images integer not null default 0 check (included_images >= 0),
  included_standard_videos integer not null default 0 check (included_standard_videos >= 0),
  included_premium_videos integer not null default 0 check (included_premium_videos >= 0),
  billing_amount_cents bigint,
  currency_code text,
  is_available_for_sale boolean not null default false,
  features jsonb not null default '{}'::jsonb check (pg_catalog.jsonb_typeof(features) = 'object'),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (hub_key, plan_code),
  constraint hub_plan_catalog_billing_pair check (
    (billing_amount_cents is null and currency_code is null)
    or (
      billing_amount_cents is not null
      and billing_amount_cents >= 0
      and currency_code is not null
      and pg_catalog.char_length(currency_code) = 3
      and currency_code = pg_catalog.upper(currency_code)
      and currency_code ~ '^[A-Z][A-Z][A-Z]'
    )
  ),
  constraint hub_plan_catalog_publish_guard check (
    status <> 'draft' or is_available_for_sale = false
  )
);

create index hub_plan_catalog_status_idx
  on public.hub_plan_catalog (hub_key, status, is_available_for_sale);

create trigger hub_plan_catalog_set_updated_at
before update on public.hub_plan_catalog
for each row execute function public.set_updated_at();

alter table public.hub_plan_catalog enable row level security;
revoke all on table public.hub_plan_catalog from public, anon, authenticated;
grant select on table public.hub_plan_catalog to service_role;

comment on table public.hub_plan_catalog is
  'Internal versioned plan catalog. Draft records are not sold and do not grant entitlements or credits.';
comment on column public.hub_plan_catalog.monthly_credit_allowance is
  'Provisional draft allowance only; not a wallet grant until a server-side subscription workflow is approved.';
comment on column public.hub_plan_catalog.billing_amount_cents is
  'Null until commercial pricing, taxes and payment terms are approved.';

insert into public.hub_plan_catalog (
  hub_key, plan_code, display_name, status, monthly_credit_allowance,
  included_images, included_standard_videos, included_premium_videos,
  billing_amount_cents, currency_code, is_available_for_sale, features
) values
(
  'affiliate', 'creator', 'Criador', 'draft', 280,
  100, 18, 0, null, null, false,
  pg_catalog.jsonb_build_object(
    'video_duration_seconds', 10,
    'video_aspect_ratio', '9:16',
    'default_video_model', 'grok_lite',
    'alternative_video_model', 'minimax',
    'credit_formula_status', 'provisional_draft',
    'credit_formula', pg_catalog.jsonb_build_object('image', 1, 'grok_lite_video', 10, 'minimax_video', 20)
  )
),
(
  'affiliate', 'studio', 'Estúdio', 'draft', 3100,
  100, 300, 0, null, null, false,
  pg_catalog.jsonb_build_object(
    'video_duration_seconds', 10,
    'video_aspect_ratio', '9:16',
    'default_video_model', 'grok_lite',
    'alternative_video_model', 'minimax',
    'credit_formula_status', 'provisional_draft',
    'credit_formula', pg_catalog.jsonb_build_object('image', 1, 'grok_lite_video', 10, 'minimax_video', 20)
  )
),
(
  'affiliate', 'max', 'Max', 'draft', 3300,
  300, 300, 0, null, null, false,
  pg_catalog.jsonb_build_object(
    'video_duration_seconds', 10,
    'video_aspect_ratio', '9:16',
    'default_video_model', 'grok_lite',
    'alternative_video_model', 'minimax',
    'credit_formula_status', 'provisional_draft',
    'credit_formula', pg_catalog.jsonb_build_object('image', 1, 'grok_lite_video', 10, 'minimax_video', 20)
  )
)
on conflict (hub_key, plan_code) do update
set display_name = excluded.display_name,
    status = 'draft',
    monthly_credit_allowance = excluded.monthly_credit_allowance,
    included_images = excluded.included_images,
    included_standard_videos = excluded.included_standard_videos,
    included_premium_videos = excluded.included_premium_videos,
    billing_amount_cents = null,
    currency_code = null,
    is_available_for_sale = false,
    features = excluded.features,
    updated_at = pg_catalog.now();

-- Keep technical action prices disabled until provider costs and commercial margins are measured.
insert into public.workspace_hub_action_prices (
  hub_key, action_key, version, credits_per_use, is_active, starts_at, ends_at
) values
  ('affiliate', 'affiliate.image.generate', 1, 1, false, null, null),
  ('affiliate', 'affiliate.video.grok_lite.generate', 1, 10, false, null, null),
  ('affiliate', 'affiliate.video.minimax.generate', 1, 20, false, null, null)
on conflict (hub_key, action_key, version) do update
set credits_per_use = excluded.credits_per_use,
    is_active = false,
    starts_at = null,
    ends_at = null;


    )
  ),
  constraint hub_plan_catalog_publish_guard check (
    status <> 'draft' or is_available_for_sale = false
  )
);

create index hub_plan_catalog_status_idx
  on public.hub_plan_catalog (hub_key, status, is_available_for_sale);

create trigger hub_plan_catalog_set_updated_at
before update on public.hub_plan_catalog
for each row execute function public.set_updated_at();

alter table public.hub_plan_catalog enable row level security;
revoke all on table public.hub_plan_catalog from public, anon, authenticated;
grant select on table public.hub_plan_catalog to service_role;

comment on table public.hub_plan_catalog is
  'Internal versioned plan catalog. Draft records are not sold and do not grant entitlements or credits.';
comment on column public.hub_plan_catalog.monthly_credit_allowance is
  'Provisional draft allowance only; not a wallet grant until a server-side subscription workflow is approved.';
comment on column public.hub_plan_catalog.billing_amount_cents is
  'Null until commercial pricing, taxes and payment terms are approved.';

insert into public.hub_plan_catalog (
  hub_key, plan_code, display_name, status, monthly_credit_allowance,
  included_images, included_standard_videos, included_premium_videos,
  billing_amount_cents, currency_code, is_available_for_sale, features
) values
(
  'affiliate', 'creator', 'Criador', 'draft', 280,
  100, 18, 0, null, null, false,
  pg_catalog.jsonb_build_object(
    'video_duration_seconds', 10,
    'video_aspect_ratio', '9:16',
    'default_video_model', 'grok_lite',
    'alternative_video_model', 'minimax',
    'credit_formula_status', 'provisional_draft',
    'credit_formula', pg_catalog.jsonb_build_object('image', 1, 'grok_lite_video', 10, 'minimax_video', 20)
  )
),
(
  'affiliate', 'studio', 'Estúdio', 'draft', 3100,
  100, 300, 0, null, null, false,
  pg_catalog.jsonb_build_object(
    'video_duration_seconds', 10,
    'video_aspect_ratio', '9:16',
    'default_video_model', 'grok_lite',
    'alternative_video_model', 'minimax',
    'credit_formula_status', 'provisional_draft',
    'credit_formula', pg_catalog.jsonb_build_object('image', 1, 'grok_lite_video', 10, 'minimax_video', 20)
  )
),
(
  'affiliate', 'max', 'Max', 'draft', 3300,
  300, 300, 0, null, null, false,
  pg_catalog.jsonb_build_object(
    'video_duration_seconds', 10,
    'video_aspect_ratio', '9:16',
    'default_video_model', 'grok_lite',
    'alternative_video_model', 'minimax',
    'credit_formula_status', 'provisional_draft',
    'credit_formula', pg_catalog.jsonb_build_object('image', 1, 'grok_lite_video', 10, 'minimax_video', 20)
  )
)
on conflict (hub_key, plan_code) do update
set display_name = excluded.display_name,
    status = 'draft',
    monthly_credit_allowance = excluded.monthly_credit_allowance,
    included_images = excluded.included_images,
    included_standard_videos = excluded.included_standard_videos,
    included_premium_videos = excluded.included_premium_videos,
    billing_amount_cents = null,
    currency_code = null,
    is_available_for_sale = false,
    features = excluded.features,
    updated_at = pg_catalog.now();

-- Keep technical action prices disabled until provider costs and commercial margins are measured.
insert into public.workspace_hub_action_prices (
  hub_key, action_key, version, credits_per_use, is_active, starts_at, ends_at
) values
  ('affiliate', 'affiliate.image.generate', 1, 1, false, null, null),
  ('affiliate', 'affiliate.video.grok_lite.generate', 1, 10, false, null, null),
  ('affiliate', 'affiliate.video.minimax.generate', 1, 20, false, null, null)
on conflict (hub_key, action_key, version) do update
set credits_per_use = excluded.credits_per_use,
    is_active = false,
    starts_at = null,
    ends_at = null;

