import { createClient } from "npm:@supabase/supabase-js@2";

const PROJECT_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ALLOWED_ORIGIN = "https://germanl7.github.io";
const ROOM_CODES = ["1234", "1234567", "12345678"];
const PUBLIC_BUCKET = "ipchat-files";
const PRIVATE_BUCKET = "ipchat-private-files";
const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "application/pdf",
  "text/plain",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function safePath(roomCode: string, name: string): string | null {
  if (!ROOM_CODES.includes(roomCode)) return null;
  if (!name || name.includes("/") || name.includes("\\") || name === "." || name === "..") return null;
  if (name.toLowerCase().includes("avatar")) return null;
  return roomCode + "/" + name;
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((v) => v.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  if (req.headers.get("origin") && req.headers.get("origin") !== ALLOWED_ORIGIN) {
    return json({ error: "Origin not allowed" }, 403);
  }
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!PROJECT_URL || !SERVICE_ROLE_KEY) return json({ error: "Server configuration is incomplete" }, 500);

  const authorization = req.headers.get("authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!token) return json({ error: "Authentication required" }, 401);

  const supabase = createClient(PROJECT_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { data: authData, error: authError } = await supabase.auth.getUser(token);
  const user = authData?.user;
  if (authError || !user?.id) return json({ error: "Invalid session" }, 401);

  let requestBody: { dry_run?: boolean };
  try {
    requestBody = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  // Preview is the default. Writes happen only when dry_run is explicitly false.
  const dryRun = requestBody?.dry_run !== false;

  const { data: rooms, error: roomsError } = await supabase
    .from("rooms")
    .select("room_code, owner_user_id, successor_user_id")
    .in("room_code", ROOM_CODES);

  if (roomsError) {
    console.error("Could not read room ownership:", roomsError.message);
    return json({ error: "Could not verify room permissions" }, 500);
  }

  const roomByCode = new Map((rooms ?? []).map((room) => [room.room_code, room]));
  const results: Array<Record<string, unknown>> = [];
  let copied = 0;
  let removedPublic = 0;
  let skippedRooms = 0;

  for (const roomCode of ROOM_CODES) {
    const room = roomByCode.get(roomCode);
    if (!room) {
      skippedRooms++;
      results.push({ room: roomCode, status: "room_not_found" });
      continue;
    }

    const isAuthorized =
      room.owner_user_id === user.id || room.successor_user_id === user.id;

    if (!isAuthorized) {
      skippedRooms++;
      results.push({ room: roomCode, status: "not_room_owner_or_successor" });
      continue;
    }

    const { data: objects, error: listError } = await supabase.storage
      .from(PUBLIC_BUCKET)
      .list(roomCode, { limit: 1000, offset: 0, sortBy: { column: "name", order: "asc" } });

    if (listError) {
      results.push({ room: roomCode, status: "list_failed", error: listError.message });
      continue;
    }

    for (const item of objects ?? []) {
      const path = safePath(roomCode, item.name);
      if (!path || !item.id) continue;

      try {
        const { data: sourceBlob, error: sourceError } = await supabase.storage
          .from(PUBLIC_BUCKET)
          .download(path);

        if (sourceError || !sourceBlob) {
          results.push({ room: roomCode, file: item.name, status: "source_download_failed" });
          continue;
        }

        const bytes = new Uint8Array(await sourceBlob.arrayBuffer());
        if (!bytes.length || bytes.length > MAX_BYTES) {
          results.push({ room: roomCode, file: item.name, status: "invalid_size", bytes: bytes.length });
          continue;
        }

        const contentType =
          item.metadata?.mimetype ||
          sourceBlob.type ||
          "application/octet-stream";

        if (!ALLOWED_TYPES.has(contentType)) {
          results.push({ room: roomCode, file: item.name, status: "unsupported_type", contentType });
          continue;
        }

        const sourceHash = await sha256(bytes);
        let targetExists = false;

        const { data: targetBlob, error: targetError } = await supabase.storage
          .from(PRIVATE_BUCKET)
          .download(path);

        if (!targetError && targetBlob) {
          targetExists = true;
          const targetHash = await sha256(new Uint8Array(await targetBlob.arrayBuffer()));
          if (targetHash !== sourceHash) {
            results.push({ room: roomCode, file: item.name, status: "target_conflict" });
            continue;
          }
        } else if (
          targetError &&
          !String(targetError.message ?? "").toLowerCase().includes("not found") &&
          String((targetError as { statusCode?: string }).statusCode ?? "") !== "404"
        ) {
          results.push({ room: roomCode, file: item.name, status: "target_check_failed" });
          continue;
        }

        const publicUrl = `${PROJECT_URL}/storage/v1/object/public/${PUBLIC_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
        const privateReference = `ipchat-private://${path}`;

        const { data: messages, error: messageError } = await supabase
          .from("messages")
          .select("id")
          .eq("attachment_url", publicUrl);

        if (messageError) {
          results.push({ room: roomCode, file: item.name, status: "message_lookup_failed" });
          continue;
        }

        if (dryRun) {
          results.push({
            room: roomCode,
            file: item.name,
            status: targetExists ? "already_copied" : "would_copy",
            linked_messages: messages?.length ?? 0,
            bytes: bytes.length,
          });
          continue;
        }

        if (!targetExists) {
          const { error: uploadError } = await supabase.storage
            .from(PRIVATE_BUCKET)
            .upload(path, bytes, {
              contentType,
              cacheControl: "3600",
              upsert: false,
            });

          if (uploadError) {
            results.push({ room: roomCode, file: item.name, status: "private_upload_failed" });
            continue;
          }
        }

        // Verify the private copy byte-for-byte before touching message rows or public data.
        const { data: verifiedBlob, error: verifyError } = await supabase.storage
          .from(PRIVATE_BUCKET)
          .download(path);

        if (verifyError || !verifiedBlob) {
          results.push({ room: roomCode, file: item.name, status: "private_verify_failed" });
          continue;
        }

        const verifiedHash = await sha256(new Uint8Array(await verifiedBlob.arrayBuffer()));
        if (verifiedHash !== sourceHash) {
          results.push({ room: roomCode, file: item.name, status: "private_hash_mismatch" });
          continue;
        }

        let updateFailed = false;
        for (const message of messages ?? []) {
          const { error: updateError } = await supabase
            .from("messages")
            .update({ attachment_url: privateReference })
            .eq("id", message.id)
            .eq("attachment_url", publicUrl);

          if (updateError) {
            updateFailed = true;
            break;
          }
        }

        if (updateFailed) {
          results.push({ room: roomCode, file: item.name, status: "message_update_failed" });
          continue;
        }

        const { data: remaining, error: remainingError } = await supabase
          .from("messages")
          .select("id")
          .eq("attachment_url", publicUrl);

        if (remainingError || (remaining?.length ?? 0) > 0) {
          results.push({ room: roomCode, file: item.name, status: "public_reference_remains" });
          continue;
        }

        const { error: removeError } = await supabase.storage
          .from(PUBLIC_BUCKET)
          .remove([path]);

        if (removeError) {
          results.push({ room: roomCode, file: item.name, status: "copied_private_public_cleanup_pending" });
          copied++;
          continue;
        }

        copied++;
        removedPublic++;
        results.push({
          room: roomCode,
          file: item.name,
          status: "migrated",
          linked_messages: messages?.length ?? 0,
          bytes: bytes.length,
        });
      } catch (error) {
        console.error("Attachment migration item failed:", roomCode, item.name, error);
        results.push({ room: roomCode, file: item.name, status: "item_failed" });
      }
    }
  }

  return json({
    mode: dryRun ? "preview" : "migration",
    user_id: user.id,
    rooms_checked: ROOM_CODES.length,
    skipped_rooms: skippedRooms,
    copied,
    public_objects_removed: removedPublic,
    results,
  });
});
