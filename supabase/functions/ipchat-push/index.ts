import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-ipchat-webhook-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const expectedSecret = (Deno.env.get("IPCHAT_WEBHOOK_SECRET") || "").trim();
  const providedSecret = (req.headers.get("x-ipchat-webhook-secret") || "").trim();

  if (!expectedSecret) {
    console.error("IP CHAT push: falta el secreto IPCHAT_WEBHOOK_SECRET en Edge Function Secrets.");
    return json({ error: "Push webhook secret is not configured" }, 500);
  }

  if (!providedSecret) {
    console.warn("IP CHAT push: el webhook llegó sin el encabezado x-ipchat-webhook-secret.");
    return json({ error: "Missing webhook secret header" }, 401);
  }

  if (providedSecret !== expectedSecret) {
    console.warn("IP CHAT push: el secreto del encabezado no coincide con IPCHAT_WEBHOOK_SECRET.");
    return json({ error: "Webhook secret mismatch" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY") || "";
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY") || "";
  const subject = Deno.env.get("VAPID_SUBJECT") || "mailto:admin@example.com";

  if (!supabaseUrl || !serviceKey || !publicKey || !privateKey) {
    return json({ error: "Push server is not configured" }, 500);
  }

  let webhook: any;
  try {
    webhook = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const table = webhook?.table;
  const record = webhook?.record;
  console.log("IP CHAT push diagnóstico:", {
    table: String(table || ""),
    hasRecord: Boolean(record),
    hasRoomCode: Boolean(record?.room_code),
    hasSenderId: Boolean(record?.sender_id || record?.sender_user_id)
  });
  if (!record || !["messages", "ipchat_dm_messages", "ipchat_voice_messages", "user_reports"].includes(table)) {
    return json({ ignored: true, reason: "Unsupported table or missing record" });
  }

  const restHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json"
  };

  async function rest(path: string, method = "GET", body?: unknown) {
    const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
      method,
      headers: { ...restHeaders, ...(method === "POST" || method === "PATCH" ? { Prefer: "return=minimal" } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!response.ok) throw new Error(`Supabase REST ${response.status}: ${await response.text()}`);
    return response.status === 204 ? null : await response.json();
  }

  let recipientIds: string[] = [];
  let roomCode = "";
  let senderName = "Usuario";
  let preview = "Te envió un mensaje.";

  try {
    if (table === "user_reports") {
      roomCode = String(record.room_code || "");
      if (!roomCode) return json({ ignored: true, reason: "Missing report room" });
      const rooms = await rest(
        `rooms?room_code=eq.${encodeURIComponent(roomCode)}&select=owner_user_id,successor_user_id`
      );
      const room = rooms?.[0];
      if (!room) return json({ ignored: true, reason: "Room not found" });
      recipientIds = [String(room.owner_user_id || ""), String(room.successor_user_id || "")].filter(Boolean);
      senderName = "Reporte nuevo";
      preview = `Se recibió un reporte: ${String(record.reason || "Revisa los reportes de tu sala.")}`;
    } else if (table === "messages" || table === "ipchat_voice_messages") {
      const isVoice = table === "ipchat_voice_messages";
      roomCode = String(record.room_code || "");
      const senderId = String(isVoice ? record.sender_id || "" : record.sender_user_id || "");
      senderName = isVoice ? "Audio nuevo" : String(record.sender_name || "Usuario");
      preview = isVoice ? "Te enviaron un audio." : String(record.content || (record.attachment_name ? "Te envió un archivo." : "Tienes un mensaje nuevo."));
      if (!roomCode || !senderId) return json({ ignored: true, reason: "Missing room or sender id" });
      const members = await rest(
        `room_members?room_code=eq.${encodeURIComponent(roomCode)}&user_id=neq.${encodeURIComponent(senderId)}&select=user_id`
      );
      recipientIds = (members || []).map((row: any) => String(row.user_id)).filter(Boolean);
    } else {
      const conversationId = String(record.conversation_id || "");
      const senderId = String(record.sender_id || "");
      if (!conversationId || !senderId) return json({ ignored: true, reason: "Missing conversation or sender id" });
      const conversations = await rest(
        `ipchat_conversations?id=eq.${encodeURIComponent(conversationId)}&select=user_one,user_two`
      );
      const conversation = conversations?.[0];
      if (!conversation) return json({ ignored: true, reason: "Conversation not found" });
      recipientIds = [String(conversation.user_one), String(conversation.user_two)].filter(id => id && id !== senderId);
      senderName = "Mensaje privado";
      preview = String(record.content || "Tienes un mensaje privado.");
    }

    recipientIds = [...new Set(recipientIds)];
    console.log("IP CHAT push destinatarios:", recipientIds.length);
    if (!recipientIds.length) return json({ sent: 0, reason: "No recipients" });

    const inFilter = recipientIds.map(id => `"${id}"`).join(",");
    const subscriptions = await rest(
      `ipchat_push_subscriptions?user_id=in.(${inFilter})&select=id,user_id,endpoint,p256dh,auth`
    );

    console.log("IP CHAT push suscripciones:", (subscriptions || []).length);
    webpush.setVapidDetails(subject, publicKey, privateKey);
    const basePath = "/IP-CHAT-2-PRUEBAS/";
    const isReport = table === "user_reports";
    const notification = JSON.stringify({
      title: isReport
        ? `IP CHAT · Reporte en sala ${roomCode}`
        : table === "ipchat_voice_messages"
          ? `IP CHAT · Audio en sala ${roomCode}`
          : table === "messages" ? `IP CHAT · Sala ${roomCode}` : "IP CHAT · Mensaje privado",
      body: isReport
        ? preview
        : table === "ipchat_voice_messages"
          ? "Te enviaron un audio en tu sala."
          : table === "messages" ? "Hay un mensaje nuevo en tu sala." : "Tienes un mensaje privado nuevo.",
      tag: isReport
        ? `ipchat-report-${roomCode}-${record.id || Date.now()}`
        : table === "ipchat_voice_messages" ? `ipchat-voice-${roomCode}` : table === "messages" ? `ipchat-room-${roomCode}` : `ipchat-private-${record.conversation_id || "message"}`,
      url: table === "messages" || table === "ipchat_voice_messages" || isReport
        ? `${basePath}?room=${encodeURIComponent(roomCode)}`
        : `${basePath}?dm=${encodeURIComponent(String(record.conversation_id))}`
    });

    let sent = 0;
    const expired: string[] = [];
    await Promise.all((subscriptions || []).map(async (subscription: any) => {
      try {
        await webpush.sendNotification({
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth }
        }, notification);
        sent++;
      } catch (error: any) {
        if (error?.statusCode === 404 || error?.statusCode === 410) expired.push(subscription.id);
        else console.error("Push delivery failed:", error?.message || error);
      }
    }));

    if (expired.length) {
      await rest(`ipchat_push_subscriptions?id=in.(${expired.join(",")})`, "DELETE");
    }

    return json({ sent, expired: expired.length });
  } catch (error) {
    console.error("IP CHAT push error:", error);
    return json({ error: "Push delivery failed" }, 500);
  }
});
