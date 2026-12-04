-- Add a distinct administrator role without changing existing roles or permissions.
alter type public.app_role add value if not exists 'admin' after 'customer';
