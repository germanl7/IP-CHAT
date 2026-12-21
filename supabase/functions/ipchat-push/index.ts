
import webpush from "npm:web-push@3.6.7";

// =====================================================
// 1. CONFIGURACIÓN CORS
// =====================================================

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-ipchat-webhook-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

// =====================================================
// 2. RESPUESTAS JSON
// =====================================================

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json"
    }
  });

// =====================================================
// 3. FUNCIÓN PRINCIPAL
// =====================================================

Deno.serve(async (req) => {

  // ---------------------------------------------------
  // 3.1. MÉTODOS PERMITIDOS
  // ---------------------------------------------------

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  // ---------------------------------------------------
  // 3.2. VERIFICAR SECRETO DEL WEBHOOK
  // ---------------------------------------------------

  const expectedSecret =
    (Deno.env.get("IPCHAT_WEBHOOK_SECRET") || "").trim();

  const providedSecret =
    (req.headers.get("x-ipchat-webhook-secret") || "").trim();

  if (!expectedSecret) {
    console.error(
      "IP CHAT push: falta el secreto IPCHAT_WEBHOOK_SECRET en Edge Function Secrets."
    );

    return json({
      error: "Push webhook secret is not configured"
    }, 500);
  }

  if (!providedSecret) {
    console.warn(
      "IP CHAT push: el webhook llegó sin el encabezado x-ipchat-webhook-secret."
    );

    return json({
      error: "Missing webhook secret header"
    }, 401);
  }

  if (providedSecret !== expectedSecret) {
    console.warn(
      "IP CHAT push: el secreto del encabezado no coincide con IPCHAT_WEBHOOK_SECRET."
    );

    return json({
      error: "Webhook secret mismatch"
    }, 401);
  }

  // ---------------------------------------------------
  // 3.3. CARGAR VARIABLES DE SUPABASE Y VAPID
  // ---------------------------------------------------

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY") || "";
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY") || "";

  const subject =
    Deno.env.get("VAPID_SUBJECT") || "mailto:admin@example.com";

  if (!supabaseUrl || !serviceKey || !publicKey || !privateKey) {
    return json({
      error: "Push server is not configured"
    }, 500);
  }

  // ---------------------------------------------------
  // 3.4. LEER DATOS DEL WEBHOOK
  // ---------------------------------------------------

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
    hasSenderId: Boolean(
      record?.sender_id || record?.sender_user_id
    )
  });

  if (
    !record ||
    ![
      "messages",
      "ipchat_dm_messages",
      "ipchat_voice_messages"
    ].includes(table)
  ) {
    return json({
      ignored: true,
      reason: "Unsupported table or missing record"
    });
  }

  // ===================================================
  // 4. CONEXIÓN CON SUPABASE REST
  // ===================================================

  const restHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json"
  };

  async function rest(
    path: string,
    method = "GET",
    body?: unknown
  ) {
    const response = await fetch(
      `${supabaseUrl}/rest/v1/${path}`,
      {
        method,
        headers: {
          ...restHeaders,
          ...(method === "POST" || method === "PATCH"
            ? { Prefer: "return=minimal" }
            : {})
        },
        body:
          body === undefined
            ? undefined
            : JSON.stringify(body)
      }
    );

    if (!response.ok) {
      throw new Error(
        `Supabase REST ${response.status}: ${await response.text()}`
      );
    }

    return response.status === 204
      ? null
      : await response.json();
  }

  function isAllowedPushEndpoint(value: unknown): boolean {
    try {
      const endpoint = new URL(String(value || ""));
      const allowedHosts = new Set([
        "fcm.googleapis.com",
        "updates.push.services.mozilla.com",
        "web.push.apple.com"
      ]);
      return endpoint.protocol === "https:" &&
        allowedHosts.has(endpoint.hostname.toLowerCase()) &&
        !endpoint.username &&
        !endpoint.password;
    } catch {
      return false;
    }
  }

  // ===================================================
  // 5. IDENTIFICAR DESTINATARIOS
  // ===================================================

  let recipientIds: string[] = [];
  let roomCode = "";
  let senderName = "Usuario";
  let preview = "Te envió un mensaje.";

  try {

    // -------------------------------------------------
    // 5.1. MENSAJES DE SALA Y AUDIOS
    // -------------------------------------------------

    if (
      table === "messages" ||
      table === "ipchat_voice_messages"
    ) {
      const isVoice =
        table === "ipchat_voice_messages";

      roomCode = String(record.room_code || "");

      const senderId = String(
        isVoice
          ? record.sender_id || ""
          : record.sender_user_id || ""
      );

      senderName = isVoice
        ? "Audio nuevo"
        : String(record.sender_name || "Usuario");

      preview = isVoice
        ? "Te enviaron un audio."
        : String(
            record.content ||
            (record.attachment_name
              ? "Te envió un archivo."
              : "Tienes un mensaje nuevo.")
          );

      if (!roomCode || !senderId) {
        return json({
          ignored: true,
          reason: "Missing room or sender id"
        });
      }

      const members = await rest(
        `room_members?room_code=eq.${encodeURIComponent(roomCode)}&user_id=neq.${encodeURIComponent(senderId)}&select=user_id`
      );

      recipientIds = (members || [])
        .map((row: any) => String(row.user_id))
        .filter(Boolean);

      // Respetar los bloqueos de cada destinatario también en las notificaciones.
      if (recipientIds.length) {
        const recipientFilter = recipientIds
          .map(id => `"${id}"`)
          .join(",");
        const blockedRows = await rest(
          `user_blocks?blocker_id=in.(${recipientFilter})&blocked_id=eq.${encodeURIComponent(senderId)}&select=blocker_id`
        );
        const blockedRecipientIds = new Set(
          (blockedRows || []).map((row: any) => String(row.blocker_id))
        );
        recipientIds = recipientIds.filter(id => !blockedRecipientIds.has(id));
      }

    } else {

      // -------------------------------------------------
      // 5.2. MENSAJES PRIVADOS
      // -------------------------------------------------

      const conversationId =
        String(record.conversation_id || "");

      const senderId =
        String(record.sender_id || "");

      if (!conversationId || !senderId) {
        return json({
          ignored: true,
          reason: "Missing conversation or sender id"
        });
      }

      const conversations = await rest(
        `ipchat_conversations?id=eq.${encodeURIComponent(conversationId)}&select=user_one,user_two`
      );

      const conversation = conversations?.[0];

      if (!conversation) {
        return json({
          ignored: true,
          reason: "Conversation not found"
        });
      }

      recipientIds = [
        String(conversation.user_one),
        String(conversation.user_two)
      ].filter(id => id && id !== senderId);

      // Si el destinatario bloqueó al remitente, no enviarle la notificación,
      // incluso si el bloqueo ocurrió después de insertar el mensaje.
      if (recipientIds.length) {
        const recipientFilter = recipientIds
          .map(id => `"${id}"`)
          .join(",");
        const blockedRows = await rest(
          `user_blocks?blocker_id=in.(${recipientFilter})&blocked_id=eq.${encodeURIComponent(senderId)}&select=blocker_id`
        );
        const blockedRecipientIds = new Set(
          (blockedRows || []).map((row: any) => String(row.blocker_id))
        );
        recipientIds = recipientIds.filter(id => !blockedRecipientIds.has(id));
      }

      senderName = "Mensaje privado";

      preview = String(
        record.content || "Tienes un mensaje privado."
      );
    }

    // -------------------------------------------------
    // 5.3. EVITAR DESTINATARIOS REPETIDOS
    // -------------------------------------------------

    recipientIds = [...new Set(recipientIds)];

    console.log(
      "IP CHAT push destinatarios:",
      recipientIds.length
    );

    if (!recipientIds.length) {
      return json({
        sent: 0,
        reason: "No recipients"
      });
    }

    // =================================================
    // 6. BUSCAR SUSCRIPCIONES PUSH
    // =================================================

    const inFilter = recipientIds
      .map(id => `"${id}"`)
      .join(",");

    const subscriptions = await rest(
      `ipchat_push_subscriptions?user_id=in.(${inFilter})&select=id,user_id,endpoint,p256dh,auth`
    );

    console.log(
      "IP CHAT push suscripciones:",
      (subscriptions || []).length
    );

    // =================================================
    // 7. CONFIGURAR NOTIFICACIONES WEB PUSH
    // =================================================

    webpush.setVapidDetails(
      subject,
      publicKey,
      privateKey
    );

    const basePath = "/IP-CHAT/";

    // -------------------------------------------------
    // 7.1. CONSTRUIR NOTIFICACIÓN
    // -------------------------------------------------

    const notification = JSON.stringify({

      title:
        table === "ipchat_voice_messages"
          ? `IP CHAT · Audio en sala ${roomCode}`
          : table === "messages"
            ? `IP CHAT · Sala ${roomCode}`
            : "IP CHAT · Mensaje privado",

      body:
        table === "ipchat_voice_messages"
          ? "Te enviaron un audio en tu sala."
          : table === "messages"
            ? "Hay un mensaje nuevo en tu sala."
            : "Tienes un mensaje privado nuevo.",

      tag:
        table === "ipchat_voice_messages"
          ? `ipchat-voice-${roomCode}`
          : table === "messages"
            ? `ipchat-room-${roomCode}`
            : `ipchat-private-${record.conversation_id || "message"}`,

      // ------------------------------------------------
      // 7.2. ABRIR LA SALA O CONVERSACIÓN CORRECTA
      // ------------------------------------------------

      url:
        table === "messages" ||
        table === "ipchat_voice_messages"

          ? `${basePath}?room=${encodeURIComponent(roomCode)}${
              table === "ipchat_voice_messages"
                ? "&voice=1"
                : ""
            }`

          : `${basePath}?dm=${encodeURIComponent(
              String(record.conversation_id)
            )}`
    });

    // =================================================
    // 8. ENVIAR NOTIFICACIONES
    // =================================================

    let sent = 0;
    const validSubscriptions = (subscriptions || []).filter(
      (subscription: any) => isAllowedPushEndpoint(subscription.endpoint)
    );
    const expired: string[] = (subscriptions || [])
      .filter((subscription: any) => !isAllowedPushEndpoint(subscription.endpoint))
      .map((subscription: any) => String(subscription.id));

    await Promise.all(
      validSubscriptions.map(
        async (subscription: any) => {

          try {

            await webpush.sendNotification(
              {
                endpoint: subscription.endpoint,
                keys: {
                  p256dh: subscription.p256dh,
                  auth: subscription.auth
                }
              },
              notification
            );

            sent++;

          } catch (error: any) {

            if (
              error?.statusCode === 404 ||
              error?.statusCode === 410
            ) {
              expired.push(subscription.id);

            } else {
              console.error(
                "Push delivery failed:",
                error?.message || error
              );
            }
          }
        }
      )
    );

    // =================================================
    // 9. ELIMINAR SUSCRIPCIONES CADUCADAS
    // =================================================

    if (expired.length) {

      await rest(
        `ipchat_push_subscriptions?id=in.(${expired.join(",")})`,
        "DELETE"
      );
    }

    // =================================================
    // 10. RESPUESTA FINAL
    // =================================================

    return json({
      sent,
      expired: expired.length
    });

  } catch (error) {

    console.error(
      "IP CHAT push error:",
      error
    );

    return json({
      error: "Push delivery failed"
    }, 500);
  }
});
