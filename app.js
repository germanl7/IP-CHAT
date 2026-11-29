
"use strict";

/* =========================================================
   IP CHAT — CONFIGURACIÓN
   ========================================================= */

const SUPABASE_URL = "TU_URL_DE_SUPABASE";
const SUPABASE_ANON_KEY = "TU_CLAVE_PUBLICA_ANON";
const STORAGE_BUCKET = "ipchat-files";

const configurationReady =
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("TU_URL") &&
  SUPABASE_ANON_KEY.length > 20 &&
  !SUPABASE_ANON_KEY.includes("TU_CLAVE");

const db = configurationReady
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;


/* =========================================================
   ELEMENTOS HTML
   ========================================================= */

const $ = (id) => document.getElementById(id);

const joinScreen = $("joinScreen");
const chatApp = $("chatApp");

const joinForm = $("joinForm");
const usernameInput = $("username");
const roomCodeInput = $("roomCode");
const joinButton = $("joinButton");
const joinError = $("joinError");
const generateRoomButton = $("generateRoom");

const sideRoomCode = $("sideRoomCode");
const headerRoomCode = $("headerRoomCode");
const onlineCount = $("onlineCount");
const membersList = $("membersList");

const messagesArea = $("messagesArea");
const messagesList = $("messagesList");
const conversationStart = $("conversationStart");

const messageForm = $("messageForm");
const messageInput = $("messageInput");
const sendButton = $("sendButton");
const attachButton = $("attachButton");
const fileInput = $("fileInput");
const sendingStatus = $("sendingStatus");
const characterCount = $("characterCount");

const leaveButton = $("leaveButton");
const clearButton = $("clearButton");

const confirmModal = $("confirmModal");
const cancelClear = $("cancelClear");
const confirmClear = $("confirmClear");

const toast = $("toast");


/* =========================================================
   ESTADO
   ========================================================= */

function getClientId() {
  let id = sessionStorage.getItem("ipchat_client_id");

  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem("ipchat_client_id", id);
  }

  return id;
}

const clientId = getClientId();

let currentUser = "";
let currentRoom = "";
let chatChannel = null;
let isSending = false;
let toastTimeout = null;


/* =========================================================
   UTILIDADES
   ========================================================= */

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimeout);

  toastTimeout = setTimeout(() => {
    toast.classList.remove("show");
  }, 3000);
}

function setSendingStatus(message) {
  sendingStatus.textContent = message;
}

function scrollToBottom() {
  messagesArea.scrollTop = messagesArea.scrollHeight;
}

function formatTime(dateValue) {
  return new Date(dateValue).toLocaleTimeString("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  });
}

function clearMessagesOnScreen() {
  messagesList.replaceChildren();
  conversationStart.classList.remove("hidden");
}

function showSystemMessage(message) {
  const element = document.createElement("div");
  element.className = "system-message";
  element.textContent = message;

  messagesList.appendChild(element);
  scrollToBottom();
}


/* =========================================================
   GENERAR CÓDIGO DE SALA
   ========================================================= */

function generateRoomCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

generateRoomButton.addEventListener("click", () => {
  roomCodeInput.value = generateRoomCode();
});

roomCodeInput.addEventListener("input", () => {
  roomCodeInput.value = roomCodeInput.value
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "");
});


/* =========================================================
   ENTRAR A LA SALA
   ========================================================= */

joinForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  joinError.textContent = "";

  if (!configurationReady || !db) {
    joinError.textContent =
      "Primero configura la URL y la clave pública de Supabase en app.js.";
    return;
  }

  const name = usernameInput.value
    .trim()
    .replace(/\s+/g, " ");

  const room = roomCodeInput.value
    .trim()
    .toUpperCase();

  if (name.length < 2 || name.length > 24) {
    joinError.textContent =
      "El nombre debe tener entre 2 y 24 caracteres.";
    return;
  }

  if (!/^[A-Z0-9-]{4,12}$/.test(room)) {
    joinError.textContent =
      "El código debe tener entre 4 y 12 caracteres.";
    return;
  }

  currentUser = name;
  currentRoom = room;

  joinButton.disabled = true;
  joinButton.innerHTML = "CONNECTING...";

  try {
    await connectToRoom();
  } catch (error) {
    console.error("Error entrando a la sala:", error);

    joinError.textContent =
      "No fue posible conectar. Revisa la configuración de Supabase.";

    if (chatChannel) {
      await db.removeChannel(chatChannel);
      chatChannel = null;
    }

    currentUser = "";
    currentRoom = "";
  } finally {
    joinButton.disabled = false;
    joinButton.innerHTML = 'ENTRAR A LA SALA <span>→</span>';
  }
});


/* =========================================================
   CREAR O ENTRAR A UNA SALA EXISTENTE
   ========================================================= */

async function prepareRoom() {
  const { error: insertError } = await db
    .from("rooms")
    .upsert(
      {
        room_code: currentRoom,
        owner_id: clientId
      },
      {
        onConflict: "room_code",
        ignoreDuplicates: true
      }
    );

  if (insertError) {
    throw insertError;
  }

  const { data, error } = await db
    .from("rooms")
    .select("room_code")
    .eq("room_code", currentRoom)
    .maybeSingle();

  if (error || !data) {
    throw error || new Error("La sala no existe.");
  }
}


/* =========================================================
   CONECTAR A SUPABASE REALTIME
   ========================================================= */

async function connectToRoom() {
  await prepareRoom();

  chatChannel = db.channel(`ipchat-room-${currentRoom}`, {
    config: {
      presence: {
        key: clientId
      },
      broadcast: {
        self: false
      }
    }
  });

  chatChannel
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "messages",
        filter: `room_code=eq.${currentRoom}`
      },
      (payload) => {
        renderMessage(payload.new);
      }
    )
    .on(
      "broadcast",
      { event: "clear" },
      () => {
        clearMessagesOnScreen();
        showToast("El historial fue borrado para todos.");
      }
    )
    .on(
      "presence",
      { event: "sync" },
      updateMembers
    )
    .on(
      "presence",
      { event: "join" },
      ({ key, newPresences }) => {
        if (key !== clientId) {
          const person = newPresences?.[0]?.name || "Alguien";
          showSystemMessage(`${person} joined the room`);
        }

        updateMembers();
      }
    )
    .on(
      "presence",
      { event: "leave" },
      ({ key, leftPresences }) => {
        if (key !== clientId) {
          const person = leftPresences?.[0]?.name || "Alguien";
          showSystemMessage(`${person} left the room`);
        }

        updateMembers();
      }
    );

  await new Promise((resolve, reject) => {
    let settled = false;

    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error("Tiempo de conexión agotado."));
      }
    }, 15000);

    chatChannel.subscribe(async (status) => {
      if (status === "SUBSCRIBED" && !settled) {
        settled = true;
        clearTimeout(timeout);

        try {
          await chatChannel.track({
            name: currentUser,
            client_id: clientId,
            joined_at: new Date().toISOString()
          });

          resolve();
        } catch (error) {
          reject(error);
        }
      }

      if (
        (status === "CHANNEL_ERROR" || status === "TIMED_OUT") &&
        !settled
      ) {
        settled = true;
        clearTimeout(timeout);
        reject(new Error("No se pudo conectar al canal."));
      }
    });
  });

  joinScreen.classList.add("hidden");
  chatApp.classList.remove("hidden");

  sideRoomCode.textContent = currentRoom;
  headerRoomCode.textContent = currentRoom;

  clearMessagesOnScreen();
  showSystemMessage(`You joined room ${currentRoom}`);

  await loadPreviousMessages();

  updateMembers();
  messageInput.focus();
}


/* =========================================================
   MOSTRAR MIEMBROS CONECTADOS
   ========================================================= */

function updateMembers() {
  if (!chatChannel) return;

  const presence = chatChannel.presenceState();
  const members = [];

  Object.values(presence).forEach((connections) => {
    connections.forEach((connection) => {
      members.push({
        id: connection.client_id,
        name: connection.name || "Usuario"
      });
    });
  });

  membersList.replaceChildren();

  members.forEach((member) => {
    const row = document.createElement("div");
    row.className = "member";

    const dot = document.createElement("span");
    dot.className = "online-dot";

    const name = document.createElement("span");
    name.className = "member-name";
    name.textContent = member.name;

    row.append(dot, name);

    if (member.id === clientId) {
      const you = document.createElement("span");
      you.className = "you-label";
      you.textContent = "(you)";
      row.appendChild(you);
    }

    membersList.appendChild(row);
  });

  onlineCount.textContent =
    `${members.length} online`;
}


/* =========================================================
   CARGAR HISTORIAL
   ========================================================= */

async function loadPreviousMessages() {
  const { data, error } = await db
    .from("messages")
    .select("*")
    .eq("room_code", currentRoom)
    .order("created_at", { ascending: true })
    .limit(300);

  if (error) {
    console.error("Error cargando mensajes:", error);
    showToast("No se pudo cargar el historial.");
    return;
  }

  messagesList.replaceChildren();

  if (data && data.length > 0) {
    conversationStart.classList.add("hidden");

    data.forEach(renderMessage);
  } else {
    conversationStart.classList.remove("hidden");
  }

  scrollToBottom();
}


/* =========================================================
   MOSTRAR MENSAJES
   ========================================================= */

function renderMessage(message) {
  if (!message || !message.id) return;

  const alreadyExists = messagesList.querySelector(
    `[data-message-id="${message.id}"]`
  );

  if (alreadyExists) return;

  conversationStart.classList.add("hidden");

  const ownMessage = message.sender_id === clientId;

  const row = document.createElement("article");

  row.className = `message-row${ownMessage ? " own" : ""}`;
  row.dataset.messageId = message.id;

  const meta = document.createElement("div");
  meta.className = "message-meta";

  if (ownMessage) {
    const time = document.createElement("span");
    time.textContent = formatTime(message.created_at);
    meta.appendChild(time);
  } else {
    const sender = document.createElement("strong");
    sender.textContent = message.sender_name || "Usuario";

    const time = document.createElement("span");
    time.textContent = formatTime(message.created_at);

    meta.append(sender, time);
  }

  const bubble = document.createElement("div");
  bubble.className = "message-bubble";

  if (message.content) {
    const content = document.createElement("div");
    content.textContent = message.content;
    bubble.appendChild(content);
  }

  if (message.attachment_url) {
    const isImage = (message.attachment_type || "")
      .startsWith("image/");

    if (isImage) {
      const image = document.createElement("img");

      image.className = "message-image";
      image.src = message.attachment_url;
      image.alt = message.attachment_name || "Imagen compartida";
      image.loading = "lazy";

      bubble.appendChild(image);
    }

    const fileLink = document.createElement("a");

    fileLink.className = "message-file";
    fileLink.href = message.attachment_url;
    fileLink.target = "_blank";
    fileLink.rel = "noopener noreferrer";
    fileLink.textContent =
      `↗ ${message.attachment_name || "Abrir archivo"}`;

    bubble.appendChild(fileLink);
  }

  row.append(meta, bubble);
  messagesList.appendChild(row);

  scrollToBottom();
}


/* =========================================================
   ENVIAR MENSAJES
   ========================================================= */

messageForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!chatChannel || isSending) return;

  const content = messageInput.value.trim();
  const file = fileInput.files[0] || null;

  if (!content && !file) return;

  if (file && file.size > 8 * 1024 * 1024) {
    showToast("El archivo supera el límite de 8 MB.");
    return;
  }

  isSending = true;
  sendButton.disabled = true;

  try {
    let attachmentUrl = null;
    let attachmentName = null;
    let attachmentType = null;

    if (file) {
      setSendingStatus("Uploading file...");

      const safeName = file.name.replace(
        /[^a-zA-Z0-9._-]/g,
        "_"
      );

      const filePath =
        `${currentRoom}/${crypto.randomUUID()}-${safeName}`;

      const { error: uploadError } = await db.storage
        .from(STORAGE_BUCKET)
        .upload(filePath, file, {
          cacheControl: "3600",
          upsert: false
        });

      if (uploadError) throw uploadError;

      const { data: publicData } = db.storage
        .from(STORAGE_BUCKET)
        .getPublicUrl(filePath);

      attachmentUrl = publicData.publicUrl;
      attachmentName = file.name;
      attachmentType = file.type || "application/octet-stream";
    }

    setSendingStatus("Encrypting & sending...");

    const { error } = await db
      .from("messages")
      .insert({
        room_code: currentRoom,
        sender_id: clientId,
        sender_name: currentUser,
        content,
        attachment_url: attachmentUrl,
        attachment_name: attachmentName,
        attachment_type: attachmentType
      });

    if (error) throw error;

    messageInput.value = "";
    fileInput.value = "";
    characterCount.textContent = "0 / 2000";
    messageInput.style.height = "auto";

    setSendingStatus("");
    messageInput.focus();

  } catch (error) {
    console.error("Error enviando mensaje:", error);
    setSendingStatus("");
    showToast("No se pudo enviar el mensaje. Intenta otra vez.");
  } finally {
    isSending = false;
    sendButton.disabled = false;
  }
});


/* =========================================================
   ADJUNTAR ARCHIVOS
   ========================================================= */

attachButton.addEventListener("click", () => {
  fileInput.click();
});

fileInput.addEventListener("change", () => {
  const file = fileInput.files[0];

  if (!file) return;

  if (file.size > 8 * 1024 * 1024) {
    showToast("El archivo supera el límite de 8 MB.");
    fileInput.value = "";
    return;
  }

  showToast(`Archivo listo: ${file.name}`);
});


/* =========================================================
   CONTADOR Y TECLADO
   ========================================================= */

messageInput.addEventListener("input", () => {
  characterCount.textContent =
    `${messageInput.value.length} / 2000`;

  messageInput.style.height = "auto";

  messageInput.style.height =
    `${Math.min(messageInput.scrollHeight, 130)}px`;
});

messageInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    messageForm.requestSubmit();
  }
});


/* =========================================================
   BORRAR HISTORIAL PARA TODOS
   ========================================================= */

clearButton.addEventListener("click", () => {
  confirmModal.classList.remove("hidden");
});

cancelClear.addEventListener("click", () => {
  confirmModal.classList.add("hidden");
});

confirmModal.addEventListener("click", (event) => {
  if (event.target === confirmModal) {
    confirmModal.classList.add("hidden");
  }
});

confirmClear.addEventListener("click", async () => {
  if (!currentRoom || !chatChannel) return;

  confirmClear.disabled = true;
  confirmClear.textContent = "Wait...";

  try {
    const { error } = await db.rpc("clear_room", {
      p_room_code: currentRoom,
      p_client_id: clientId
    });

    if (error) throw error;

    await chatChannel.send({
      type: "broadcast",
      event: "clear",
      payload: { room: currentRoom }
    });

    clearMessagesOnScreen();
    showToast("Historial eliminado para todos.");

  } catch (error) {
    console.error("Error borrando el chat:", error);

    showToast(
      "No se pudo borrar. Solo el creador de la sala puede hacerlo."
    );
  } finally {
    confirmClear.disabled = false;
    confirmClear.textContent = "OK";
    confirmModal.classList.add("hidden");
  }
});


/* =========================================================
   SALIR DE LA SALA
   ========================================================= */

leaveButton.addEventListener("click", leaveRoom);

async function leaveRoom() {
  if (chatChannel) {
    try {
      await chatChannel.untrack();
      await db.removeChannel(chatChannel);
    } catch (error) {
      console.error("Error saliendo de la sala:", error);
    }
  }

  chatChannel = null;
  currentUser = "";
  currentRoom = "";

  messagesList.replaceChildren();
  membersList.replaceChildren();

  messageInput.value = "";
  fileInput.value = "";
  sendingStatus.textContent = "";

  chatApp.classList.add("hidden");
  joinScreen.classList.remove("hidden");

  onlineCount.textContent = "0 online";
  joinError.textContent = "";

  showToast("Has salido de la sala.");
}


/* =========================================================
   COMPROBAR CONFIGURACIÓN
   ========================================================= */

if (!configurationReady) {
  console.warn(
    "IP CHAT: configura SUPABASE_URL y SUPABASE_ANON_KEY en app.js."
  );
}
