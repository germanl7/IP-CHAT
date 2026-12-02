-- IP CHAT: private storage for new room attachments.
-- Existing ipchat-files stays public so historical attachments and avatars keep working.

BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'ipchat-private-files',
  'ipchat-private-files',
  false,
  8388608,
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf',
    'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]::text[]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "IPChat private files room members read" ON storage.objects;
CREATE POLICY "IPChat private files room members read"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'ipchat-private-files'
  AND EXISTS (
    SELECT 1
    FROM public.room_members rm
    WHERE rm.room_code = (storage.foldername(name))[1]
      AND rm.user_id = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS "IPChat private files room members upload" ON storage.objects;
CREATE POLICY "IPChat private files room members upload"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'ipchat-private-files'
  AND EXISTS (
    SELECT 1
    FROM public.room_members rm
    WHERE rm.room_code = (storage.foldername(name))[1]
      AND rm.user_id = (SELECT auth.uid())
  )
);

COMMIT;
