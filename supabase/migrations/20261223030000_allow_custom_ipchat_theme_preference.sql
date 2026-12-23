-- Allow the custom appearance option to persist in user preferences.
-- The background image itself remains in the user's local IndexedDB store.
alter table public.ipchat_user_preferences
  drop constraint if exists ipchat_user_preferences_theme_check;

alter table public.ipchat_user_preferences
  add constraint ipchat_user_preferences_theme_check
  check (theme = any (array['dark'::text, 'midnight'::text, 'contrast'::text, 'custom'::text]));
