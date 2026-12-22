-- ROLLBACK-ONLY PROPOSAL. Bucket is created only via Storage API in
-- disposable CI; never manipulate storage bucket/object rows directly.
-- Restrictive policies protect this dedicated bucket even if a different
-- feature has a permissive policy on storage tables. Service role bypasses
-- RLS: the server adapter is trusted and never offers an overwrite endpoint.
create policy luminar_private_media_objects_server_only on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id <> 'luminar-affiliate-media-private')
  with check (bucket_id <> 'luminar-affiliate-media-private');
create policy luminar_private_media_bucket_server_only on storage.buckets
  as restrictive for all to anon, authenticated
  using (id <> 'luminar-affiliate-media-private')
  with check (id <> 'luminar-affiliate-media-private');
