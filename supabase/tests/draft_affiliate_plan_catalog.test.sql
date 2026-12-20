begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(25);

select extensions.ok(to_regclass('public.hub_plan_catalog') is not null, 'hub plan catalog exists');
select extensions.ok((select relrowsecurity from pg_catalog.pg_class where oid='public.hub_plan_catalog'::regclass), 'hub plan catalog has RLS enabled');
select extensions.ok(not has_table_privilege('anon','public.hub_plan_catalog','SELECT'), 'anon cannot read internal plan catalog');
select extensions.ok(not has_table_privilege('authenticated','public.hub_plan_catalog','SELECT'), 'authenticated cannot read draft plan catalog');
select extensions.ok(has_table_privilege('service_role','public.hub_plan_catalog','SELECT'), 'trusted backend can read plan catalog');
select extensions.is((select count(*)::integer from public.hub_plan_catalog where hub_key='affiliate'), 3, 'three Affiliate draft plans are provisioned');
select extensions.is((select count(*)::integer from public.hub_plan_catalog where hub_key='seller'), 0, 'no Seller plan was invented');
select extensions.is((select monthly_credit_allowance::bigint from public.hub_plan_catalog where hub_key='affiliate' and plan_code='creator'), 280::bigint, 'Creator draft allowance is 280 credits');
select extensions.ok((select included_images=100 and included_standard_videos=18 from public.hub_plan_catalog where hub_key='affiliate' and plan_code='creator'), 'Creator includes 100 images and 18 standard videos');
select extensions.is((select monthly_credit_allowance::bigint from public.hub_plan_catalog where hub_key='affiliate' and plan_code='studio'), 3100::bigint, 'Studio draft allowance is 3100 credits');
select extensions.ok((select included_images=100 and included_standard_videos=300 from public.hub_plan_catalog where hub_key='affiliate' and plan_code='studio'), 'Studio includes 100 images and up to 300 standard videos');
select extensions.is((select monthly_credit_allowance::bigint from public.hub_plan_catalog where hub_key='affiliate' and plan_code='max'), 3300::bigint, 'Max draft allowance is 3300 credits');
select extensions.ok((select included_images=300 and included_standard_videos=300 from public.hub_plan_catalog where hub_key='affiliate' and plan_code='max'), 'Max includes 300 images and up to 300 standard videos');
select extensions.is((select count(*)::integer from public.hub_plan_catalog where hub_key='affiliate' and features->>'video_duration_seconds'='8'), 3, 'every Affiliate plan uses exactly 8 seconds of video');
select extensions.throws_ok(
  'update public.hub_plan_catalog set features = jsonb_set(features, ''{video_duration_seconds}'', ''10''::jsonb) where hub_key = ''affiliate''',
  '23514',
  'new row for relation "hub_plan_catalog" violates check constraint "hub_plan_catalog_affiliate_video_duration"',
  'Affiliate plans cannot revert to 10 seconds'
);
select extensions.is((select count(*)::integer from public.hub_plan_catalog where status='draft' and not is_available_for_sale), 3, 'all plans remain drafts and unavailable for sale');
select extensions.is((select count(*)::integer from public.hub_plan_catalog where billing_amount_cents is not null or currency_code is not null), 0, 'no unapproved BRL pricing is invented');
select extensions.is((select count(*)::integer from public.workspace_hub_action_prices where hub_key='affiliate' and version=1), 3, 'three versioned technical action prices are provisioned');
select extensions.is((select count(*)::integer from public.workspace_hub_action_prices where hub_key='affiliate' and is_active), 0, 'all Affiliate action prices remain inactive');
select extensions.is((select credits_per_use::bigint from public.workspace_hub_action_prices where hub_key='affiliate' and action_key='affiliate.shopee.image.generate' and version=1), 1::bigint, 'draft image action costs one provisional credit');
select extensions.is((select credits_per_use::bigint from public.workspace_hub_action_prices where hub_key='affiliate' and action_key='affiliate.shopee.video.grok_lite.generate' and version=1), 10::bigint, 'draft Grok Lite video action costs ten provisional credits');
select extensions.is((select credits_per_use::bigint from public.workspace_hub_action_prices where hub_key='affiliate' and action_key='affiliate.shopee.video.minimax.generate' and version=1), 20::bigint, 'draft MiniMax video action costs twenty provisional credits');
select extensions.ok(not has_table_privilege('authenticated','public.workspace_hub_action_prices','SELECT') and has_table_privilege('service_role','public.workspace_hub_action_prices','SELECT'), 'action pricing remains backend-only');
select extensions.throws_ok(
  'insert into public.hub_plan_catalog (hub_key, plan_code, display_name, monthly_credit_allowance, billing_amount_cents, currency_code) values (''affiliate'', ''invalid_currency_only'', ''Invalid draft'', 0, null, ''BRL'')',
  '23514',
  'new row for relation "hub_plan_catalog" violates check constraint "hub_plan_catalog_billing_pair"',
  'currency cannot be set without a billing amount'
);
select extensions.throws_ok(
  'insert into public.hub_plan_catalog (hub_key, plan_code, display_name, monthly_credit_allowance, billing_amount_cents, currency_code) values (''affiliate'', ''invalid_amount_only'', ''Invalid draft'', 0, 9900, null)',
  '23514',
  'new row for relation "hub_plan_catalog" violates check constraint "hub_plan_catalog_billing_pair"',
  'billing amount cannot be set without currency'
);

select * from extensions.finish();
rollback;