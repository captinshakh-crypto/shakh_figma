-- Manual rollback for 202612150001_shakh_tiktok_official_integration.sql
-- Review the current state and export any needed configuration before running.
-- This removes only the TikTok integration table and dedicated TikTok video bucket.
-- It does not touch products, merchants, orders, wallets, commissions or other storage buckets.

drop policy if exists platform_integrations_super_admin_only on public.platform_integrations;
drop table if exists public.platform_integrations;

drop policy if exists tiktok_media_super_admin_upload on storage.objects;
drop policy if exists tiktok_media_super_admin_delete on storage.objects;

-- WARNING: This deletes any video assets currently stored in the TikTok bucket.
delete from storage.objects where bucket_id = 'tiktok-media';
delete from storage.buckets where id = 'tiktok-media';
