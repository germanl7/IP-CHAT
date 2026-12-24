
"use strict";

/* =========================================================
   IP CHAT — CONFIGURACIÓN
   ========================================================= */

const SUPABASE_URL = "https://xetcepbrgcqqosuexzaz.supabase.co";
const IPCHAT_PUBLIC_URL = "https://germanl7.github.io/IP-CHAT/";
const SUPABASE_ANON_KEY = "sb_publishable_ANaV9f8ioDBm_TNIrplmkQ_-VbRjklE";
const STORAGE_BUCKET = "ipchat-avatars";
const PRIVATE_FILES_BUCKET = "ipchat-private-files";
const PRIVATE_ATTACHMENT_PREFIX = "ipchat-private://";
const VOICE_ATTACHMENT_PREFIX = "ipchat-voice://";
const ipchatSignedFileUrlCache = new Map();

const configurationReady =
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("TU_URL") &&
  SUPABASE_ANON_KEY.length > 20 &&
  !SUPABASE_ANON_KEY.includes("TU_CLAVE");

const db = configurationReady
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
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
const enterRoomModeButton = $("enterRoomMode");
const createRoomModeButton = $("createRoomMode");
const roomCapacityField = $("roomCapacityField");
const roomCapacityInput = $("roomCapacity");
const roomDetailsFields = $("roomDetailsFields");
const explorePublicRoomsButton = $("explorePublicRoomsButton");
const roomInfoButton = $("roomInfoButton");
const roomInfoModal = $("roomInfoModal");
let roomActionMode = "join";
let roomVisibility = "private";

function setRoomActionMode(mode) {
  roomActionMode = mode === "create" ? "create" : "join";
  enterRoomModeButton.classList.toggle("active", roomActionMode === "join");
  createRoomModeButton.classList.toggle("active", roomActionMode === "create");
  roomCapacityField.classList.toggle("hidden", roomActionMode !== "create");
  roomDetailsFields?.classList.toggle("hidden", roomActionMode !== "create");
  joinButton.innerHTML = roomActionMode === "create"
    ? 'CREAR SALA <span>→</span>'
    : 'ENTRAR A LA SALA <span>→</span>';
  const visibilityNote = $("roomVisibilityNote");
  if (visibilityNote) {
    visibilityNote.textContent = roomVisibility === "public"
      ? "SALA PÚBLICA · Cualquier usuario con cuenta podrá entrar mientras haya cupo."
      : "SALA PRIVADA · Solo podrán entrar las personas invitadas por ti.";
    visibilityNote.classList.toggle("hidden", roomActionMode !== "create");
  }
  joinError.textContent = "";
}
enterRoomModeButton.addEventListener("click", () => setRoomActionMode("join"));
createRoomModeButton.addEventListener("click", () => $("createRoomTypeModal").classList.remove("hidden"));
$("choosePublicRoom").addEventListener("click", () => {
  roomVisibility = "public";
  $("createRoomTypeModal").classList.add("hidden");
  setRoomActionMode("create");
});
$("choosePrivateRoom").addEventListener("click", () => {
  roomVisibility = "private";
  $("createRoomTypeModal").classList.add("hidden");
  setRoomActionMode("create");
});
$("cancelRoomType").addEventListener("click", () => $("createRoomTypeModal").classList.add("hidden"));

const authPanel = $("authPanel");
const roomPanel = $("roomPanel");
const loginForm = $("loginForm");
const registerForm = $("registerForm");
const loginEmail = $("loginEmail");
const loginPassword = $("loginPassword");
const registerName = $("registerName");
const registerEmail = $("registerEmail");
const registerPassword = $("registerPassword");
const authError = $("authError");
const authNotice = $("authNotice");
const showLoginButton = $("showLogin");
const showRegisterButton = $("showRegister");
const signedInName = $("signedInName");
const randomPublicRoomButton = $("randomPublicRoomButton");
const sidebarSignOut = $("sidebarSignOut");
const roomHistoryToggleButton = $("roomHistoryToggleButton");
const roomHistoryPanel = $("roomHistoryPanel");
const roomHistoryStatus = $("roomHistoryStatus");
const roomHistoryList = $("roomHistoryList");

const sideRoomCode = $("sideRoomCode");
const headerRoomCode = $("headerRoomCode");
const roomTitleButton = $("roomTitleButton");
const roomDisplayTitle = $("roomDisplayTitle");
const onlineCount = $("onlineCount");
const membersList = $("membersList");

const messagesArea = $("messagesArea");
const messagesList = $("messagesList");
const conversationStart = $("conversationStart");

const messageForm = $("messageForm");
const messageInput = $("messageInput");
const sendButton = $("sendButton");
const attachButton = $("attachButton");
const voiceButton = $("voiceButton");
const fileInput = $("fileInput");
const sendingStatus = $("sendingStatus");
const characterCount = $("characterCount");

const leaveButton = $("leaveButton");
const clearButton = $("clearButton");

const confirmModal = $("confirmModal");
const cancelClear = $("cancelClear");
const confirmClear = $("confirmClear");
const messageDeleteModal = $("messageDeleteModal");
const cancelMessageDelete = $("cancelMessageDelete");
const confirmMessageDelete = $("confirmMessageDelete");

const toast = $("toast");
const messageSearch = $("messageSearch");
const emojiButton = $("emojiButton");
const replyPreview = $("replyPreview");
const replyText = $("replyText");
const cancelReply = $("cancelReply");


/* =========================================================
   ESTADO
   ========================================================= */

let currentSession = null;
let currentProfileName = "";
let currentRoomDisplayName = "CHAT ACTUAL";
let currentRoomHistoryClearedAt = null;
let profileLoadPromise = null;

function setAuthMessage(message, isError = false) {
  authError.textContent = isError ? message : "";
  authNotice.textContent = isError ? "" : message;
}

function showAuthState() {
  const signedIn = Boolean(currentSession?.user);
  joinScreen.classList.toggle("join-screen-active", signedIn);
  authPanel.classList.toggle("hidden", signedIn);
  roomPanel.classList.toggle("hidden", !signedIn);
  joinForm.classList.toggle("hidden", !signedIn);
  if (signedIn) {
    loadRoomHistory().catch(error => {
      console.warn("No se pudo cargar el historial de salas:", error);
    });
    currentProfileName = currentProfileName ||
      currentSession.user.user_metadata?.username ||
      currentSession.user.email?.split("@")[0] ||
      "Usuario";
    signedInName.textContent = currentProfileName;
    usernameInput.value = currentProfileName;
    usernameInput.readOnly = true;
  }
}

async function loadCurrentProfile() {
  const userId = currentSession?.user?.id;
  if (!userId) return;

  // Compartir solo la carga de la misma cuenta. Si cambia la sesión,
  // iniciar una consulta nueva sin esperar el resultado de la cuenta anterior.
  if (profileLoadPromise?.userId === userId) {
    return profileLoadPromise.promise;
  }

  let loadPromise;
  loadPromise = (async () => {
    try {
      const { data, error } = await db
        .from("profiles")
        .select("username")
        .eq("id", userId)
        .maybeSingle();

      if (currentSession?.user?.id !== userId) return;
      if (!error && data?.username) currentProfileName = data.username;
      showAuthState();
    } catch (error) {
      console.warn("No se pudo cargar el perfil actual:", error);
    } finally {
      // Una consulta vieja nunca debe borrar la referencia de una nueva.
      if (profileLoadPromise?.promise === loadPromise) {
        profileLoadPromise = null;
      }
    }
  })();

  profileLoadPromise = { userId, promise: loadPromise };
  return loadPromise;
}

function savedRoomStorageKey(userId) {
  return `ipchat:last-room:${userId}`;
}

let roomHistoryRequest = null;
let roomHistoryRenderToken = 0;

async function loadRoomHistory(force = false) {
  const userId = currentSession?.user?.id;
  if (!userId || !db) return;

  if (!force && roomHistoryRequest?.userId === userId) {
    return roomHistoryRequest.promise;
  }

  const token = ++roomHistoryRenderToken;
  roomHistoryStatus.textContent = "CARGANDO TUS SALAS…";
  roomHistoryList.replaceChildren();

  const request = (async () => {
    const { data, error } = await db
      .from("user_room_history")
      .select("room_code,last_seen_at")
      .eq("user_id", userId)
      .order("last_seen_at", { ascending: false })
      .limit(12);

    if (token !== roomHistoryRenderToken || currentSession?.user?.id !== userId) return;
    if (error) {
      console.error("Error consultando el historial de salas:", error);
      roomHistoryStatus.textContent = "No se pudo cargar el historial. Puedes entrar usando el código de la sala.";
      return;
    }

    roomHistoryList.replaceChildren();
    if (!data?.length) {
      roomHistoryStatus.textContent = "AÚN NO TIENES SALAS GUARDADAS. Cuando visites una sala, aparecerá aquí.";
      return;
    }

    roomHistoryStatus.textContent = `${data.length} SALA${data.length === 1 ? "" : "S"} RECIENTE${data.length === 1 ? "" : "S"}`;
    const { data: roomRoles } = await db.from("rooms").select("room_code,owner_user_id,successor_user_id").in("room_code", data.map(item => item.room_code));
    if (token !== roomHistoryRenderToken || currentSession?.user?.id !== userId) return;
    const roleByCode = new Map((roomRoles || []).map(room => [room.room_code, room]));
    data.forEach(item => {
      const card = document.createElement("article");
      card.className = "ipchat-history-item";

      const details = document.createElement("button");
      details.type = "button";
      details.className = "ipchat-history-details ipchat-history-open";
      details.setAttribute("aria-label", `Entrar a la sala ${item.room_code}`);

      const title = document.createElement("strong");
      title.textContent = `SALA ${item.room_code}`;

      const lastVisit = document.createElement("span");
      const date = item.last_seen_at ? new Date(item.last_seen_at) : null;
      lastVisit.textContent = date && !Number.isNaN(date.getTime())
        ? `Última visita · ${date.toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })}`
        : "Sala visitada anteriormente";

      details.addEventListener("click", () => {
        roomCodeInput.value = item.room_code;
        setRoomActionMode("join");
        joinForm.requestSubmit();
      });
      const menuWrap = document.createElement("div");
      menuWrap.className = "ipchat-history-menu-wrap";
      const menuButton = document.createElement("button");
      menuButton.type = "button";
      menuButton.className = "ipchat-history-menu-button";
      menuButton.textContent = "⋮";
      menuButton.setAttribute("aria-label", "Opciones de la sala");
      const menu = document.createElement("div");
      menu.className = "ipchat-history-menu hidden";
      const addHistoryAction = (label, handler, danger = false) => {
        const action = document.createElement("button");
        action.type = "button";
        action.textContent = label;
        if (danger) action.classList.add("danger");
        action.addEventListener("click", () => { menu.classList.add("hidden"); handler(); });
        menu.appendChild(action);
      };
      addHistoryAction("Borrar", async () => {
        if (!window.confirm(`¿Quitar la sala ${item.room_code} de tus salas recientes? No se borrará la sala ni sus mensajes.`)) return;
        const { error: deleteError } = await db.from("user_room_history").delete().eq("user_id", userId).eq("room_code", item.room_code);
        if (deleteError) return showToast("No se pudo quitar la sala del historial.");
        showToast("Sala quitada de tus salas recientes.");
        await loadRoomHistory(true);
      }, true);
      const roomRole = roleByCode.get(item.room_code);
      if (roomRole && (roomRole.owner_user_id === userId || roomRole.successor_user_id === userId)) {
        addHistoryAction("Editar código", async () => {
          const proposed = window.prompt("Nuevo código de la sala (4 a 12 letras, números o guiones):", item.room_code);
          if (proposed === null) return;
          const nextCode = proposed.trim().toUpperCase();
          if (!/^[A-Z0-9-]{4,12}$/.test(nextCode)) return showToast("El código debe tener entre 4 y 12 caracteres válidos.");
          if (nextCode === item.room_code) return;
          const { error: changeError } = await db.rpc("ipchat_change_room_code", { p_old_room_code: item.room_code, p_new_room_code: nextCode });
          if (changeError) {
            const reason = String(changeError.message || "");
            return showToast(reason.includes("ROOM_CODE_TAKEN") ? "Ese código ya está ocupado." : reason.includes("ROOM_ADMIN_ONLY") ? "Solo el administrador puede cambiar el código." : "No se pudo cambiar el código de la sala.");
          }
          showToast("Código de sala actualizado.");
          if (currentRoom === item.room_code) {
            await leaveRoom();
            roomCodeInput.value = nextCode;
            setRoomActionMode("join");
            joinForm.requestSubmit();
          } else await loadRoomHistory(true);
        });
      }
      menuButton.addEventListener("click", event => {
        event.stopPropagation();
        document.querySelectorAll(".ipchat-history-menu").forEach(open => { if (open !== menu) open.classList.add("hidden"); });
        menu.classList.toggle("hidden");
      });
      menuWrap.append(menuButton, menu);
      details.append(title, lastVisit);
      card.append(details, menuWrap);
      roomHistoryList.appendChild(card);
    });
  })();

  roomHistoryRequest = { userId, promise: request };
  try {
    return await request;
  } finally {
    if (roomHistoryRequest?.promise === request) roomHistoryRequest = null;
  }
}

async function saveRoomHistory(roomCode) {
  const userId = currentSession?.user?.id;
  const normalizedCode = String(roomCode || "").trim().toUpperCase();
  if (!userId || !/^[A-Z0-9-]{4,12}$/.test(normalizedCode)) return;

  const { error } = await db
    .from("user_room_history")
    .upsert({
      user_id: userId,
      room_code: normalizedCode,
      last_seen_at: new Date().toISOString()
    }, { onConflict: "user_id,room_code" });

  if (error) {
    console.warn("No se pudo guardar esta sala en el historial:", error);
    return;
  }
  await loadRoomHistory(true);
}

roomHistoryToggleButton.addEventListener("click", () => {
  const collapsed = !roomHistoryPanel.classList.contains("hidden");
  roomHistoryPanel.classList.toggle("hidden", collapsed);
  roomHistoryToggleButton.setAttribute("aria-expanded", String(!collapsed));
});

let pendingPushTargetPromise = null;

async function openPendingPushTarget() {
  if (pendingPushTargetPromise) return pendingPushTargetPromise;

  pendingPushTargetPromise = (async () => {
    const params = new URLSearchParams(window.location.search);
    const pendingConversation = params.get("dm");

    if (pendingConversation && window.ipchatOpenDirectConversationById) {
      await window.ipchatOpenDirectConversationById(pendingConversation);
      params.delete("dm");
      const nextUrl = window.location.pathname + (params.toString() ? "?" + params.toString() : "") + window.location.hash;
      window.history.replaceState({}, "", nextUrl);
      return true;
    }

    const pendingRoom = (params.get("room") || "").trim().toUpperCase();
    if (!/^[A-Z0-9-]{4,12}$/.test(pendingRoom)) return false;

    try {
      const openVoice = params.get("voice") === "1";
      const needsConnection = currentRoom !== pendingRoom || !chatChannel;

      if (needsConnection) {
        currentUser = currentProfileName ||
          currentSession?.user?.user_metadata?.username ||
          currentSession?.user?.email?.split("@")[0] ||
          "Usuario";
        currentRoom = pendingRoom;

        // Mostrar la interfaz de inmediato; la validación y Realtime siguen
        // en segundo plano. Las políticas de Supabase siguen protegiendo los datos.
        joinScreen.classList.add("hidden");
        chatApp.classList.remove("hidden");
        sideRoomCode.textContent = pendingRoom;
        headerRoomCode.textContent = pendingRoom;
        clearMessagesOnScreen();
        showSystemMessage("Conectando a la sala…");

        if (openVoice && typeof window.ipchatOpenVoiceMessages === "function") {
          window.ipchatOpenVoiceMessages();
        }

        const connection = connectToRoom({ fastOpen: true });
        connection.then(() => {
          if (currentSession?.user?.id) {
            localStorage.setItem(savedRoomStorageKey(currentSession.user.id), pendingRoom);
            saveRoomHistory(pendingRoom).catch(error => {
              console.warn("No se pudo guardar la sala abierta desde una notificación:", error);
            });
          }
        }).catch(error => {
          console.error("No se pudo conectar a la sala desde la notificación:", error);
          showToast("No se pudo conectar a esa sala. Comprueba que todavía tengas acceso.");
        });
      } else if (openVoice && typeof window.ipchatOpenVoiceMessages === "function") {
        window.ipchatOpenVoiceMessages();
      }

      params.delete("voice");
      params.delete("room");
      const nextUrl = window.location.pathname + (params.toString() ? "?" + params.toString() : "") + window.location.hash;
      window.history.replaceState({}, "", nextUrl);
      showToast(openVoice ? "Abriendo tus audios…" : "Abriendo la sala…");
      return true;
    } catch (error) {
      console.error("No se pudo abrir la sala desde la notificación:", error);
      currentRoom = "";
      currentUser = "";
      showToast("No se pudo abrir esa sala. Comprueba que todavía tengas acceso.");
      return false;
    } finally {
      joinButton.disabled = false;
      joinButton.innerHTML = 'ENTRAR A LA SALA <span>→</span>';
    }
  })();

  try {
    return await pendingPushTargetPromise;
  } finally {
    pendingPushTargetPromise = null;
  }
}

async function restoreAuthSession() {
  if (!db) {
    setAuthMessage("No se pudo conectar con el servicio de inicio de sesión. Recarga la página e inténtalo de nuevo.", true);
    showAuthState();
    return;
  }

  let sessionResult;
  try {
    sessionResult = await db.auth.getSession();
  } catch (error) {
    console.error("No se pudo consultar la sesión guardada:", error);
    setAuthMessage("No se pudo recuperar la sesión por un problema de conexión. Recarga la página e inténtalo de nuevo.", true);
    showAuthState();
    return;
  }

  const { data, error } = sessionResult;
  if (error) {
    console.error("Error recuperando la sesión:", error);
    setAuthMessage("No se pudo recuperar la sesión. Inicia sesión nuevamente.", true);
    showAuthState();
    return;
  }

  currentSession = data.session;
  if (!currentSession) {
    showAuthState();
    return;
  }

  // Mostrar la aplicación apenas se recupera la sesión. El perfil se completa
  // en segundo plano para que una consulta lenta no retrase la entrada.
  showAuthState();
  loadCurrentProfile().catch(error => {
    console.warn("El perfil se completará después:", error);
  });

  // Priorizar el destino de una notificación sin bloquear la interfaz.
  const openedPushTarget = await openPendingPushTarget();
  if (openedPushTarget) return;

  // La sesión se restaura, pero nunca se entra a una sala automáticamente.
  // El usuario elige una sala desde el historial o introduce un código.

}

function switchAuthTab(mode) {
  const registering = mode === "register";
  loginForm.classList.toggle("hidden", registering);
  registerForm.classList.toggle("hidden", !registering);
  showLoginButton.classList.toggle("active", !registering);
  showRegisterButton.classList.toggle("active", registering);
  setAuthMessage("");
}

showLoginButton.addEventListener("click", () => switchAuthTab("login"));
showRegisterButton.addEventListener("click", () => switchAuthTab("register"));

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!db) return setAuthMessage("No se pudo conectar con Supabase.", true);
  const button = $("loginButton");
  button.disabled = true;
  button.textContent = "CONECTANDO...";
  setAuthMessage("");
  try {
    const { data, error } = await db.auth.signInWithPassword({
      email: loginEmail.value.trim(),
      password: loginPassword.value
    });
    if (error) throw error;
    currentSession = data.session;
    // Desbloquear la entrada inmediatamente; el nombre del perfil se actualiza
    // cuando termine la consulta, sin dejar esperando la pantalla de acceso.
    showAuthState();
    loadCurrentProfile().catch(error => {
      console.warn("El perfil se completará después del inicio de sesión:", error);
    });

    // Si la sesión se inició después de abrir una notificación,
    // procesar ahora el destino pendiente (sala o conversación).
    await openPendingPushTarget();

    setAuthMessage("Sesión iniciada correctamente.");
    loginPassword.value = "";
  } catch (error) {
    setAuthMessage(error.message || "No fue posible iniciar sesión.", true);
  } finally {
    button.disabled = false;
    button.innerHTML = 'ENTRAR A IP CHAT <span>→</span>';
  }
});

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!db) return setAuthMessage("No se pudo conectar con Supabase.", true);
  const name = registerName.value.trim().replace(/\s+/g, " ");
  const email = registerEmail.value.trim();
  const password = registerPassword.value;
  if (name.length < 2 || name.length > 24) {
    return setAuthMessage("El nombre debe tener entre 2 y 24 caracteres.", true);
  }
  if (password.length < 8) {
    return setAuthMessage("La contraseña debe tener al menos 8 caracteres.", true);
  }
  const button = $("registerButton");
  button.disabled = true;
  button.textContent = "CREANDO CUENTA...";
  setAuthMessage("");
  try {
    const { data, error } = await db.auth.signUp({
      email,
      password,
      options: { data: { username: name } }
    });
    if (error) throw error;
    currentSession = data.session;
    currentProfileName = name;
    if (currentSession) {
      await loadCurrentProfile();
      setAuthMessage("Cuenta creada. Ya puedes entrar a una sala.");
    } else {
      switchAuthTab("login");
      setAuthMessage("Cuenta creada. Revisa tu correo y confirma la dirección para poder iniciar sesión.");
    }
    registerPassword.value = "";
  } catch (error) {
    setAuthMessage(error.message || "No fue posible crear la cuenta.", true);
  } finally {
    button.disabled = false;
    button.innerHTML = 'CREAR MI CUENTA <span>→</span>';
  }
});

async function signOutUser() {
  if (chatChannel) await leaveRoom();
  const { error } = await db.auth.signOut();
  if (error) {
    showToast("No se pudo cerrar la sesión.");
    return;
  }
  currentSession = null;
  currentProfileName = "";
  usernameInput.value = "";
  roomPanel.classList.add("hidden");
  joinForm.classList.add("hidden");
  authPanel.classList.remove("hidden");
  setAuthMessage("Sesión cerrada.");
}

randomPublicRoomButton.addEventListener("click", openRandomPublicRoom);
sidebarSignOut.addEventListener("click", signOutUser);

db?.auth.onAuthStateChange((event, session) => {
  currentSession = session;
  // INITIAL_SESSION también se recupera en restoreAuthSession().
  // Ignorarlo evita arrancar dos restauraciones al abrir la aplicación.
  if (event === "INITIAL_SESSION") return;

  if (!session) {
    currentProfileName = "";
    profileLoadPromise = null;
    roomHistoryRequest = null;
    roomHistoryRenderToken++;
    roomHistoryList.replaceChildren();
    roomHistoryStatus.textContent = "Inicia sesión para ver tus salas guardadas.";
    showAuthState();
  } else {
    queueMicrotask(async () => {
      try {
        await loadCurrentProfile();
        await openPendingPushTarget();
      } catch (error) {
        console.error("Error actualizando la sesión de IP CHAT:", error);
        showToast("La sesión se inició, pero algunos datos tardaron en cargar.");
      }
    });
  }
});

let currentUser = "";
let currentRoom = "";
let isCurrentRoomOwner = false;
let chatChannel = null;
let roomConnectionToken = 0;
let isSending = false;
let toastTimeout = null;
let replyTarget = null;
const blockedUserIds = new Set();
const messageCache = new Map();
const hiddenMessageIds = new Set();
let pendingMessageDelete = null;
const quickEmojis = ["😀","😂","🥰","😍"];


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

function isSafeIpChatStorageUrl(value) {
  try {
    const url = new URL(String(value || ""), window.location.href);
    const expectedOrigin = new URL(SUPABASE_URL).origin;
    const avatarBucketPath = url.pathname.startsWith("/storage/v1/object/public/ipchat-avatars/") ||
      url.pathname.startsWith("/storage/v1/object/public/ipchat-files/avatars/");
    return url.protocol === "https:" &&
      url.origin === expectedOrigin &&
      avatarBucketPath;
  } catch {
    return false;
  }
}

function isIpChatPrivateAttachment(value) {
  return typeof value === "string" && value.startsWith(PRIVATE_ATTACHMENT_PREFIX);
}

function isSafeIpChatSignedFileUrl(value) {
  try {
    const url = new URL(String(value || ""), window.location.href);
    const expectedOrigin = new URL(SUPABASE_URL).origin;
    return url.protocol === "https:" &&
      url.origin === expectedOrigin &&
      url.pathname.startsWith("/storage/v1/object/sign/" + PRIVATE_FILES_BUCKET + "/");
  } catch {
    return false;
  }
}

async function resolveIpChatAttachmentUrl(value) {
  if (isSafeIpChatStorageUrl(value)) return value;
  if (String(value || "").startsWith(VOICE_ATTACHMENT_PREFIX) && currentSession?.user) {
    const voicePath = String(value).slice(VOICE_ATTACHMENT_PREFIX.length);
    if (!voicePath || voicePath.startsWith("/") || voicePath.split("/").some(part => part === "." || part === "..")) return null;
    const cacheKey = currentSession.user.id + ":voice:" + voicePath;
    const cached = ipchatSignedFileUrlCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.url;
    const { data, error } = await db.storage.from("ipchat-voice").createSignedUrl(voicePath, 300);
    if (error || !data?.signedUrl) {
      console.warn("No se pudo autorizar el audio privado:", error);
      return null;
    }
    try {
      const signed = new URL(data.signedUrl, window.location.href);
      if (signed.origin !== new URL(SUPABASE_URL).origin ||
          !signed.pathname.startsWith("/storage/v1/object/sign/ipchat-voice/")) return null;
    } catch { return null; }
    ipchatSignedFileUrlCache.set(cacheKey, { url: data.signedUrl, expiresAt: Date.now() + 4 * 60 * 1000 });
    return data.signedUrl;
  }
  if (!isIpChatPrivateAttachment(value) || !currentSession?.user) return null;

  const filePath = value.slice(PRIVATE_ATTACHMENT_PREFIX.length);
  if (!filePath || filePath.startsWith("/") || filePath.split("/").some(part => part === "." || part === "..")) return null;

  // Separar la caché por usuario evita reutilizar enlaces temporales
  // si alguien cierra sesión y otra cuenta inicia sesión en el mismo navegador.
  const cacheKey = currentSession.user.id + ":" + filePath;
  const cached = ipchatSignedFileUrlCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.url;

  const { data, error } = await db.storage
    .from(PRIVATE_FILES_BUCKET)
    .createSignedUrl(filePath, 300);

  if (error || !data?.signedUrl || !isSafeIpChatSignedFileUrl(data.signedUrl)) {
    console.warn("No se pudo autorizar el archivo privado de IP CHAT:", error);
    return null;
  }

  ipchatSignedFileUrlCache.set(cacheKey, {
    url: data.signedUrl,
    expiresAt: Date.now() + 4 * 60 * 1000
  });
  return data.signedUrl;
}

function getInitials(name) {
  return String(name || "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join("") || "U";
}

let notificationAudioContext = null;

async function playMessageSound() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    // Reutilizar el contexto evita crear uno nuevo para cada notificación.
    if (!notificationAudioContext || notificationAudioContext.state === "closed") {
      notificationAudioContext = new AudioContextClass();
    }

    if (notificationAudioContext.state === "suspended") {
      await notificationAudioContext.resume();
    }
    if (notificationAudioContext.state !== "running") return;

    const audio = notificationAudioContext;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(740, audio.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(520, audio.currentTime + 0.13);
    gain.gain.setValueAtTime(0.0001, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, audio.currentTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.18);

    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.addEventListener("ended", () => {
      oscillator.disconnect();
      gain.disconnect();
    }, { once: true });

    oscillator.start();
    oscillator.stop(audio.currentTime + 0.19);
  } catch (error) {
    // Si el navegador o el dispositivo no permiten reproducir el aviso,
    // IP CHAT sigue funcionando sin interrumpir el envío de mensajes o audios.
    console.warn("El sonido de notificación no está disponible:", error);
  }
}

function notifyIncomingMessage(message) {
  if (!message || message.sender_user_id === currentSession?.user?.id || message.sender_id === currentSession?.user?.id) return;

  playMessageSound();

  const sender = message.sender_name || "Usuario";
  showToast(`Nuevo mensaje de ${sender}`);

  if (document.hidden) {
    document.title = "● Nuevo mensaje | IP CHAT";
  }
}

async function notifyRoomReport(report) {
  if (!report?.room_code || !currentSession?.user?.id || report.room_code !== currentRoom) return;

  const { data: room, error } = await db.from("rooms")
    .select("owner_user_id,successor_user_id")
    .eq("room_code", report.room_code)
    .maybeSingle();

  if (error || !room) return;
  const userId = currentSession.user.id;
  if (room.owner_user_id !== userId && room.successor_user_id !== userId) return;

  playMessageSound();
  showToast("⚑ Nuevo reporte recibido. Revisa REPORTES RECIBIDOS.");
  document.title = "● Nuevo reporte | IP CHAT";
  window.ipchatRefreshReportBadge?.();
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    document.title = "IP CHAT — Sala de Mensajes";
    window.ipchatRefreshReportBadge?.();
  }
});

// Cerrar todos los menús al tocar cualquier zona fuera del botón o del propio menú.
// No se ignora el contenedor completo: así también se cierran al tocar espacios vacíos
// dentro de la fila o tarjeta que contiene el menú.
document.addEventListener("click", (event) => {
  const clickedMenu = event.target.closest(".message-more-menu, .ipchat-saved-menu, .ipchat-history-menu");
  const clickedTrigger = event.target.closest(".message-more-button, .ipchat-saved-menu-button, .ipchat-history-menu-button");

  if (!clickedMenu && !clickedTrigger) {
    document.querySelectorAll(".message-more-menu, .ipchat-saved-menu, .ipchat-history-menu").forEach(menu => {
      menu.classList.add("hidden");
    });
  }

  const app = document.getElementById("chatApp");
  if (
    app?.classList.contains("mobile-menu-open") &&
    !event.target.closest(".mobile-menu-button, .mobile-drawer, .sidebar")
  ) {
    app.classList.remove("mobile-menu-open");
  }
});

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
  hiddenMessageIds.clear();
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
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const randomValues = new Uint8Array(8);
  crypto.getRandomValues(randomValues);
  return Array.from(randomValues, (value) => alphabet[value % alphabet.length]).join("");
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

let roomJoinInProgress = false;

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

  const capacity = Number(roomCapacityInput.value || 10);
  if (roomActionMode === "create" &&
      (!Number.isInteger(capacity) || capacity < 2 || capacity > 100)) {
    joinError.textContent = "El cupo debe estar entre 2 y 100 participantes.";
    return;
  }

  if (roomJoinInProgress) return;
  roomJoinInProgress = true;
  joinButton.disabled = true;
  joinButton.textContent = roomActionMode === "create" ? "CREANDO SALA..." : "CONECTANDO...";

  try {
    if (roomActionMode === "create") {
      const { error: createError } = await db.rpc("ipchat_create_room", {
        p_room_code: room,
        p_max_participants: capacity,
        p_is_public: roomVisibility === "public"
      });
      if (createError) {
        if (createError.message?.includes("ROOM_CODE_EXISTS") || createError.code === "23505") {
          const suggestions = [generateRoomCode().slice(0, 6), generateRoomCode().slice(0, 6), generateRoomCode().slice(0, 6)];
          joinError.textContent = "ESTA CONTRASEÑA YA EXISTE. Prueba con alguno de estos códigos: " + suggestions.join(" · ") + ". También puedes generar otro con ↻.";
          currentUser = "";
          currentRoom = "";
          return;
        }
        throw createError;
      }
      const { error: infoError } = await db.rpc("ipchat_update_room_info", {
        p_room_code: room,
        p_description: $("newRoomDescription").value.trim(),
        p_rules: $("newRoomRules").value.trim(),
        p_category: $("newRoomCategory").value.trim() || "General"
      });
      if (infoError) throw infoError;
    }
    await connectToRoom({ fastOpen: true });
    window.ipchatRefreshReportBadge?.();
    if (currentSession?.user?.id) {
      localStorage.setItem(savedRoomStorageKey(currentSession.user.id), currentRoom);
      saveRoomHistory(currentRoom).catch(error => {
        console.warn("No se pudo actualizar el historial de salas:", error);
      });
    }
  } catch (error) {
    console.error("Error entrando a la sala:", error);

    const detail = [
      error?.message,
      error?.details,
      error?.hint,
      error?.code ? `Código: ${error.code}` : ""
    ].filter(Boolean).join(" | ");

    joinError.textContent = detail.includes("ROOM_INVITE_REQUIRED")
      ? "Esta sala es privada. Solo puedes entrar si el propietario te envía una invitación a tu cuenta."
      : detail
        ? `Error de Supabase: ${detail}`
        : "No fue posible conectar. Abre la consola del navegador (F12) para ver el error.";

    if (chatChannel) {
      const failedChannel = chatChannel;
      chatChannel = null;
      try {
        await db.removeChannel(failedChannel);
      } catch (cleanupError) {
        console.warn("No se pudo limpiar el canal después del fallo de entrada:", cleanupError);
      }
    }

    currentUser = "";
    currentRoom = "";
    joinError.setAttribute("role", "alert");
    joinError.setAttribute("aria-live", "assertive");
  } finally {
    roomJoinInProgress = false;
    joinButton.disabled = false;
    joinButton.innerHTML = roomActionMode === "create"
      ? 'CREAR SALA <span>→</span>'
      : 'ENTRAR A LA SALA <span>→</span>';
  }
});


async function openRandomPublicRoom() {
  if (!currentSession?.user?.id || !db) {
    joinError.textContent = "Inicia sesión para entrar a una sala pública.";
    return;
  }
  const name = usernameInput.value.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 24) {
    joinError.textContent = "Tu nombre debe tener entre 2 y 24 caracteres.";
    return;
  }
  if (roomJoinInProgress) return;
  roomJoinInProgress = true;
  randomPublicRoomButton.disabled = true;
  randomPublicRoomButton.textContent = "BUSCANDO SALA…";
  joinError.textContent = "";
  currentUser = name;
  try {
    const { data: roomCode, error } = await db.rpc("ipchat_join_random_public_room");
    if (error) throw error;
    if (!roomCode) {
      joinError.textContent = "Por ahora no hay salas públicas disponibles con cupo. Inténtalo más tarde.";
      return;
    }
    currentRoom = String(roomCode).toUpperCase();
    await connectToRoom({ fastOpen: true });
    window.ipchatRefreshReportBadge?.();
    if (currentSession?.user?.id) {
      localStorage.setItem(savedRoomStorageKey(currentSession.user.id), currentRoom);
      saveRoomHistory(currentRoom).catch(error => console.warn("No se pudo actualizar el historial de salas:", error));
    }
  } catch (error) {
    console.error("Error buscando una sala pública:", error);
    const detail = [error?.message, error?.details, error?.hint].filter(Boolean).join(" | ");
    joinError.textContent = detail || "No se pudo encontrar una sala pública. Inténtalo de nuevo.";
    currentUser = "";
    currentRoom = "";
    if (chatChannel) {
      const failedChannel = chatChannel;
      chatChannel = null;
      try { await db.removeChannel(failedChannel); } catch (cleanupError) {
        console.warn("No se pudo limpiar el canal tras el fallo:", cleanupError);
      }
    }
  } finally {
    roomJoinInProgress = false;
    randomPublicRoomButton.disabled = false;
    randomPublicRoomButton.textContent = "SALA AL AZAR";
  }
}


async function openPublicRoomExplorer() {
  if (!currentSession?.user?.id || !db) return showToast("Inicia sesión para explorar salas.");
  const modal = $("ipchatPublicRoomExplorer");
  if (!modal) return;
  modal.classList.remove("hidden");
  const list = $("ipchatPublicRoomList");
  const search = $("ipchatPublicRoomSearch");
  const status = $("ipchatPublicRoomStatus");
  let requestToken = 0;
  const load = async () => {
    const token = ++requestToken;
    list.replaceChildren();
    status.textContent = "BUSCANDO SALAS PÚBLICAS…";
    const { data, error } = await db.rpc("ipchat_list_public_rooms", {
      p_search: search.value.trim()
    });
    if (token !== requestToken) return;
    if (error) {
      status.textContent = "No se pudieron cargar las salas. Inténtalo de nuevo.";
      console.error("Error explorando salas públicas:", error);
      return;
    }
    if (!data?.length) {
      status.textContent = "No hay salas públicas disponibles con cupo. Prueba otra búsqueda o vuelve más tarde.";
      return;
    }
    status.textContent = data.length + " SALA" + (data.length === 1 ? "" : "S") + " DISPONIBLE" + (data.length === 1 ? "" : "S");
    data.forEach(room => {
      const card = document.createElement("article");
      card.className = "ipchat-public-room-card";
      const top = document.createElement("div");
      top.className = "ipchat-public-room-top";
      const title = document.createElement("strong");
      title.textContent = room.display_name || "Sala " + room.room_code;
      const category = document.createElement("span");
      category.textContent = room.category || "General";
      top.append(title, category);
      const description = document.createElement("p");
      description.textContent = room.description || "Esta sala todavía no tiene descripción.";
      const meta = document.createElement("small");
      meta.textContent = "Anfitrión: " + (room.owner_name || "Usuario") + " · " + room.member_count + "/" + room.max_participants + " conectados";
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = "Ver reglas y detalles";
      const rules = document.createElement("p");
      rules.textContent = room.rules || "El anfitrión todavía no ha publicado reglas adicionales.";
      details.append(summary, rules);
      const enter = document.createElement("button");
      enter.type = "button";
      enter.className = "ipchat-public-room-enter";
      enter.textContent = "ENTRAR A ESTA SALA →";
      enter.addEventListener("click", () => {
        $("roomCode").value = room.room_code;
        setRoomActionMode("join");
        modal.classList.add("hidden");
        joinForm.requestSubmit();
      });
      card.append(top, description, meta, details, enter);
      list.appendChild(card);
    });
  };
  search.oninput = () => {
    clearTimeout(search._ipchatTimer);
    search._ipchatTimer = setTimeout(load, 220);
  };
  $("ipchatPublicRoomClose").onclick = () => modal.classList.add("hidden");
  await load();
}
explorePublicRoomsButton?.addEventListener("click", openPublicRoomExplorer);

async function openRoomInformation() {
  if (!currentRoom || !currentSession?.user?.id) return;
  const status = $("roomInfoStatus");
  status.textContent = "Cargando información…";
  roomInfoModal.classList.remove("hidden");
  const { data, error } = await db.from("rooms")
    .select("room_code,display_name,description,rules,category,owner_user_id,is_public")
    .eq("room_code", currentRoom).maybeSingle();
  if (error || !data) {
    status.textContent = "No se pudo cargar la información de esta sala.";
    return;
  }
  $("roomInfoTitle").textContent = data.display_name || "Sala " + data.room_code;
  $("roomInfoOwner").textContent = (data.is_public ? "SALA PÚBLICA" : "SALA PRIVADA") + " · Código " + data.room_code;
  $("roomInfoCategory").value = data.category || "General";
  $("roomInfoDescription").value = data.description || "";
  $("roomInfoRules").value = data.rules || "";
  const canEdit = data.owner_user_id === currentSession.user.id;
  ["roomInfoCategory","roomInfoDescription","roomInfoRules"].forEach(id => $(id).disabled = !canEdit);
  $("roomInfoSave").classList.toggle("hidden", !canEdit);
  status.textContent = canEdit ? "Puedes editar la categoría, descripción y reglas de tu sala." : "Información publicada por el propietario de la sala.";
}
roomInfoButton?.addEventListener("click", openRoomInformation);
$("roomInfoClose")?.addEventListener("click", () => roomInfoModal.classList.add("hidden"));
roomInfoModal?.addEventListener("click", event => { if (event.target === roomInfoModal) roomInfoModal.classList.add("hidden"); });
$("roomInfoSave")?.addEventListener("click", async () => {
  const button = $("roomInfoSave");
  const category = $("roomInfoCategory").value.trim();
  const description = $("roomInfoDescription").value.trim();
  const rules = $("roomInfoRules").value.trim();
  if (category.length < 2 || category.length > 32 || description.length > 280 || rules.length > 1200) {
    return $("roomInfoStatus").textContent = "Revisa los límites: categoría 2–32, descripción hasta 280 y reglas hasta 1200 caracteres.";
  }
  button.disabled = true;
  try {
    const { error } = await db.rpc("ipchat_update_room_info", {
      p_room_code: currentRoom, p_description: description, p_rules: rules, p_category: category
    });
    if (error) throw error;
    $("roomInfoStatus").textContent = "Información actualizada correctamente.";
    showToast("Información de la sala guardada.");
  } catch (error) {
    console.error("No se pudo guardar la información de la sala:", error);
    $("roomInfoStatus").textContent = "No se pudo guardar. Comprueba que seas el propietario.";
  } finally { button.disabled = false; }
});

/* =========================================================
   VALIDAR ACCESO A UNA SALA EXISTENTE
   ========================================================= */

function updateRoomTitleUI() {
  if (!roomDisplayTitle || !roomTitleButton) return;
  roomDisplayTitle.textContent = currentRoomDisplayName || "CHAT ACTUAL";
  roomTitleButton.disabled = !isCurrentRoomOwner;
  roomTitleButton.classList.toggle("owner-editable", Boolean(isCurrentRoomOwner));
  roomTitleButton.title = isCurrentRoomOwner ? "Cambiar el nombre de esta sala" : "Nombre de la sala";
  roomTitleButton.setAttribute("aria-label", isCurrentRoomOwner
    ? "Cambiar nombre de sala: " + currentRoomDisplayName
    : "Nombre de sala: " + currentRoomDisplayName);
}

roomTitleButton?.addEventListener("click", async () => {
  if (!isCurrentRoomOwner || !currentRoom) return;
  const proposed = window.prompt("Escribe el nuevo nombre de esta sala (2 a 40 caracteres):", currentRoomDisplayName || "CHAT ACTUAL");
  if (proposed === null) return;
  const cleanName = proposed.trim().replace(/\s+/g, " ");
  if (cleanName.length < 2 || cleanName.length > 40) return showToast("El nombre debe tener entre 2 y 40 caracteres.");
  if (cleanName === currentRoomDisplayName) return;
  roomTitleButton.disabled = true;
  try {
    const { data, error } = await db.rpc("ipchat_set_room_display_name", {
      p_room_code: currentRoom,
      p_display_name: cleanName
    });
    if (error) throw error;
    currentRoomDisplayName = data || cleanName;
    updateRoomTitleUI();
    await chatChannel?.send({
      type: "broadcast", event: "room-title",
      payload: { room_code: currentRoom, display_name: currentRoomDisplayName }
    });
    showToast("Nombre de la sala actualizado.");
  } catch (error) {
    console.error("No se pudo cambiar el nombre de la sala:", error);
    showToast(String(error?.message || "").includes("ROOM_OWNER_ONLY")
      ? "Solo el propietario puede cambiar el nombre."
      : "No se pudo guardar el nombre de la sala.");
  } finally {
    updateRoomTitleUI();
  }
});

async function prepareRoom() {
  if (!currentSession?.user?.id) {
    throw new Error("Debes iniciar sesión para entrar a una sala.");
  }
  const { data: joined, error } = await db.rpc("ipchat_join_room", {
    p_room_code: currentRoom
  });
  if (error) throw error;
  if (joined !== true) {
    throw new Error("ROOM_NOT_FOUND: No existe una sala con ese código. Comprueba el código o crea una sala nueva.");
  }

  // El botón solo se muestra al propietario real registrado en la tabla rooms.
  const { data: roomData, error: roomError } = await db
    .from("rooms")
    .select("owner_user_id,display_name")
    .eq("room_code", currentRoom)
    .maybeSingle();
  if (roomError) throw roomError;
  isCurrentRoomOwner = roomData?.owner_user_id === currentSession.user.id;
  currentRoomDisplayName = roomData?.display_name || "CHAT ACTUAL";
  updateRoomTitleUI();
  // Aunque sea propietario, el botón permanece oculto hasta abrir Ajustes.
  clearButton.classList.add("hidden");
}


/* =========================================================
   CONECTAR A SUPABASE REALTIME
   ========================================================= */

async function connectToRoom(options = {}) {
  const fastOpen = options.fastOpen === true;
  const connectionToken = ++roomConnectionToken;
  currentRoomHistoryClearedAt = null;

  // Evita reutilizar un canal Realtime que ya fue suscrito.
  // Supabase exige registrar todos los callbacks antes de subscribe().
  if (chatChannel) {
    const previousChannel = chatChannel;
    chatChannel = null;
    try {
      await db.removeChannel(previousChannel);
    } catch (error) {
      console.warn("No se pudo cerrar el canal anterior de la sala:", error);
    }
  }

  // Son consultas independientes: ejecutarlas juntas reduce la espera.
  await Promise.all([prepareRoom(), loadBlockedUsers()]);

  if (connectionToken !== roomConnectionToken) return;
  const channel = db.channel(`ipchat-room-${currentRoom}-${connectionToken}`, {
    config: {
      presence: {
        key: currentSession.user.id
      },
      broadcast: {
        self: false
      }
    }
  });

  chatChannel = channel;
  channel
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "messages",
        filter: `room_code=eq.${currentRoom}`
      },
      (payload) => {
        renderMessage(payload.new, true);
      }
    )
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "messages",
        filter: `room_code=eq.${currentRoom}`
      },
      (payload) => {
        const oldRow = messagesList.querySelector(`[data-message-id="${payload.new.id}"]`);
        if (oldRow) oldRow.remove();
        messageCache.set(payload.new.id, payload.new);
        renderMessage(payload.new, false);
      }
    )
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "user_reports",
        filter: `room_code=eq.${currentRoom}`
      },
      (payload) => {
        notifyRoomReport(payload.new);
      }
    )
    .on(
      "postgres_changes",
      {
        event: "DELETE",
        schema: "public",
        table: "messages"
      },
      (payload) => {
        const deletedId = payload.old?.id;
        if (!deletedId) return;
        messagesList.querySelector(`[data-message-id="${deletedId}"]`)?.remove();
        messageCache.delete(deletedId);
      }
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "message_reactions"
      },
      (payload) => {
        const messageId = payload.new?.message_id || payload.old?.message_id;
        if (!messageId) return;
        const row = messagesList.querySelector(`[data-message-id="${messageId}"]`);
        const reactionArea = row?.querySelector(".message-reactions");
        if (reactionArea) loadReactionCounts(messageId, reactionArea);
      }
    )
    .on(
      "broadcast",
      { event: "typing" },
      ({ payload }) => {
        if (!payload || payload.user_id === currentSession?.user?.id) return;
        showTypingIndicator(payload.is_typing ? (payload.name || "Alguien") : "");
      }
    )
    .on(
      "broadcast",
      { event: "room-title" },
      ({ payload }) => {
        if (payload?.room_code !== currentRoom || typeof payload.display_name !== "string") return;
        currentRoomDisplayName = payload.display_name;
        updateRoomTitleUI();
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
      "broadcast",
      { event: "room-dissolved" },
      ({ payload }) => {
        if (payload?.room_code !== currentRoom) return;
        void leaveRoom("La sala fue disuelta por su propietario.");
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
        if (key !== currentSession?.user?.id) {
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
        if (key !== currentSession?.user?.id) {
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

    channel.subscribe(async (status, subscriptionError) => {
      if (connectionToken !== roomConnectionToken || chatChannel !== channel) {
        if (!settled) { settled = true; clearTimeout(timeout); resolve(); }
        return;
      }
      if (status === "SUBSCRIBED" && !settled) {
        settled = true;
        clearTimeout(timeout);

        // La suscripción confirma que la sala está conectada. La presencia
        // se registra en segundo plano para que un fallo de track() no expulse
        // al usuario ni bloquee la apertura del chat.
        resolve();

        Promise.resolve(channel.track({
          name: currentUser,
          client_id: currentSession.user.id,
          avatar_url: ipchatProfile?.avatar_url || null,
          joined_at: new Date().toISOString()
        })).then(result => {
          if (result && result !== "ok") {
            console.warn("Realtime conectó la sala, pero la presencia respondió:", result);
          }
        }).catch(error => {
          console.warn("Realtime conectó la sala, pero no se pudo registrar la presencia:", error);
        });
      }

      if (
        (status === "CHANNEL_ERROR" || status === "TIMED_OUT") &&
        !settled
      ) {
        settled = true;
        clearTimeout(timeout);
        const reason = subscriptionError?.message || subscriptionError?.reason || subscriptionError?.toString?.();
        console.error("IP CHAT Realtime subscription failed:", status, subscriptionError || null);
        reject(new Error(reason
          ? `No se pudo conectar al canal Realtime (${status}): ${reason}`
          : `No se pudo conectar al canal Realtime (${status}). Revisa la conexión y los permisos de la sala.`));
      }
    });
  });

  if (connectionToken !== roomConnectionToken || chatChannel !== channel) return;

  // La pantalla del chat se mostrará al terminar las tareas esenciales.
  sideRoomCode.textContent = currentRoom;
  headerRoomCode.textContent = currentRoom;

  clearMessagesOnScreen();
  showSystemMessage(`You joined room ${currentRoom}`);

  if (fastOpen) {
    // No bloquear la apertura de la sala ni de la pestaña de audios.
    // merge evita borrar mensajes nuevos que lleguen por Realtime mientras carga.
    loadPreviousMessages({ merge: true }).catch(error => {
      console.error("Error cargando el historial en segundo plano:", error);
    });
  } else {
    await loadPreviousMessages();
  }

  updateMembers();
  messageInput.focus();
}


/* =========================================================
   MOSTRAR MIEMBROS CONECTADOS
   ========================================================= */

function updateMembers() {
  if (!chatChannel) return;

  const presence = chatChannel.presenceState();

  // Una misma cuenta puede abrir IP CHAT en varias pestañas o dispositivos.
  // Mostrar una sola fila por usuario, aunque Realtime mantenga varias presencias.
  const uniqueMembers = new Map();

  Object.values(presence).forEach((connections) => {
    connections.forEach((connection) => {
      const userId = connection.client_id;
      if (!userId) return;

      if (!uniqueMembers.has(userId)) {
        uniqueMembers.set(userId, {
          id: userId,
          name: connection.name || "Usuario"
        });
      }
    });
  });

  const members = [...uniqueMembers.values()]
    .sort((a, b) => a.name.localeCompare(b.name, "es"));

  membersList.replaceChildren();

  members.forEach((member) => {
    const row = document.createElement("div");
    row.className = "member";
    row.dataset.userName = member.name;

    const avatar = document.createElement("span");
    avatar.className = "avatar member-avatar";
    avatar.textContent = getInitials(member.name);
    avatar.title = member.name;

    const dot = document.createElement("span");
    dot.className = "online-dot";

    const name = document.createElement("span");
    name.className = "member-name";
    name.textContent = member.name;

    row.append(avatar, dot, name);

    if (member.id === currentSession?.user?.id) {
      const you = document.createElement("span");
      you.className = "you-label";
      you.textContent = "(you)";
      row.appendChild(you);
    }

    membersList.appendChild(row);
    const activeSearch = messageSearch?.value.trim().toLocaleLowerCase("es") || "";
    row.classList.toggle("search-hidden", Boolean(activeSearch) && !member.name.toLocaleLowerCase("es").includes(activeSearch));
  });

  document.querySelector(".members-section")?.classList.toggle("searching", Boolean(messageSearch?.value.trim()));

  onlineCount.textContent =
    `${members.length} online`;
}


/* =========================================================
   CARGAR HISTORIAL
   ========================================================= */

async function loadPreviousMessages(options = {}) {
  const merge = options.merge === true;
  const roomCodeAtStart = currentRoom;
  const userIdAtStart = currentSession?.user?.id;
  const { data: hiddenRows, error: hiddenError } = await db
    .from("ipchat_hidden_messages")
    .select("message_id")
    .eq("user_id", userIdAtStart)
    .eq("room_code", roomCodeAtStart);

  if (currentRoom !== roomCodeAtStart || currentSession?.user?.id !== userIdAtStart) return;
  if (hiddenError) {
    console.error("No se pudieron cargar los mensajes ocultos:", hiddenError);
    showToast("No se pudo cargar la lista de mensajes ocultos.");
    return;
  }
  hiddenMessageIds.clear();
  (hiddenRows || []).forEach(item => hiddenMessageIds.add(item.message_id));

  const { data: clearMarker, error: markerError } = await db
    .from("ipchat_user_room_clear_markers")
    .select("cleared_at")
    .eq("user_id", userIdAtStart)
    .eq("room_code", roomCodeAtStart)
    .maybeSingle();

  if (currentRoom !== roomCodeAtStart || currentSession?.user?.id !== userIdAtStart) return;
  if (markerError) {
    console.error("No se pudo consultar el punto de limpieza personal:", markerError);
    showToast("No se pudo cargar tu historial personal.");
    return;
  }
  currentRoomHistoryClearedAt = clearMarker?.cleared_at || null;

  let messagesQuery = db
    .from("messages")
    .select("*")
    .eq("room_code", roomCodeAtStart);
  if (currentRoomHistoryClearedAt) {
    messagesQuery = messagesQuery.gt("created_at", currentRoomHistoryClearedAt);
  }
  const { data, error } = await messagesQuery
    .order("created_at", { ascending: true })
    .limit(300);

  // Descartar resultados antiguos si el usuario salió o cambió de sala mientras cargaba.
  if (currentRoom !== roomCodeAtStart || currentSession?.user?.id !== userIdAtStart) return;

  if (error) {
    console.error("Error cargando mensajes:", error);
    showToast("No se pudo cargar el historial.");
    return;
  }

  if (!merge) messagesList.replaceChildren();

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

function closeFloatingMessageMenu(menu, home = menu?._ipchatHome) {
  if (!menu) return;
  menu.classList.add("hidden");
  menu.classList.remove("message-more-menu-floating");
  menu.style.removeProperty("left");
  menu.style.removeProperty("top");
  if (home?.isConnected) home.appendChild(menu);
}

function closeAllFloatingMessageMenus() {
  document.querySelectorAll(".message-more-menu-floating").forEach(menu => closeFloatingMessageMenu(menu));
}

document.addEventListener("click", event => {
  if (!event.target.closest(".message-more-wrap, .message-more-menu-floating")) closeAllFloatingMessageMenus();
});

function renderMessage(message, isRealtime = false) {
  if (!message || !message.id || hiddenMessageIds.has(message.id)) return;
  if (currentRoomHistoryClearedAt && message.created_at &&
      new Date(message.created_at).getTime() <= new Date(currentRoomHistoryClearedAt).getTime()) return;

  const alreadyExists = messagesList.querySelector(
    `[data-message-id="${message.id}"]`
  );

  if (alreadyExists) return;

  conversationStart.classList.add("hidden");

  const senderUserId = message.sender_user_id || null;
  if (senderUserId && blockedUserIds.has(senderUserId)) return;
  messageCache.set(message.id, message);

  const ownMessage = senderUserId === currentSession?.user?.id || message.sender_id === currentSession?.user?.id;

  const row = document.createElement("article");

  row.className = `message-row${ownMessage ? " own" : ""}`;
  row.dataset.messageId = message.id;
  row.dataset.senderName = String(message.sender_name || currentUser || "");

  const meta = document.createElement("div");
  meta.className = "message-meta";

  if (ownMessage) {
    meta.hidden = true;
  } else {
    const senderName = message.sender_name || "Usuario";
    const avatar = document.createElement("span");
    avatar.className = "avatar message-avatar";
    avatar.textContent = getInitials(senderName);
    avatar.title = senderName;

    const sender = document.createElement("strong");
    sender.textContent = senderName;

    meta.append(avatar, sender);
  }

  

  const bubble = document.createElement("div");
  bubble.className = "message-bubble";

  if (message.content) {
    const content = document.createElement("div");
    content.textContent = message.content;
    bubble.appendChild(content);
  }

  if (message.attachment_url) {
    const privateOrLegacy = isIpChatPrivateAttachment(message.attachment_url) ||
      String(message.attachment_url || "").startsWith(VOICE_ATTACHMENT_PREFIX) ||
      isSafeIpChatStorageUrl(message.attachment_url);

    if (privateOrLegacy) {
      const isImage = (message.attachment_type || "").startsWith("image/");
      const attachmentStatus = document.createElement("span");
      attachmentStatus.className = "message-file";
      attachmentStatus.textContent = "Comprobando acceso al archivo…";
      bubble.appendChild(attachmentStatus);

      resolveIpChatAttachmentUrl(message.attachment_url).then(fileUrl => {
        if (!row.isConnected) return;
        if (!fileUrl) {
          attachmentStatus.textContent = "Archivo privado: no tienes acceso o ya no está disponible.";
          return;
        }
        attachmentStatus.remove();

        if ((message.attachment_type || "").startsWith("audio/")) {
          const audio = document.createElement("audio");
          audio.className = "message-audio";
          audio.controls = true;
          audio.preload = "metadata";
          audio.setAttribute("aria-label", message.attachment_name || "Mensaje de voz");
          audio.src = fileUrl;
          bubble.appendChild(audio);
          return;
        } else if (isImage) {
          const image = document.createElement("img");
          image.className = "message-image";
          image.src = fileUrl;
          image.alt = message.attachment_name || "Imagen compartida";
          image.loading = "lazy";
          image.referrerPolicy = "no-referrer";
          bubble.appendChild(image);

          addMenuAction("☆ Guardar imagen", () => {
            const key = "ipchat_saved_images_" + (currentSession?.user?.id || "guest");
            let saved = [];
            try { saved = JSON.parse(localStorage.getItem(key) || "[]"); } catch (_) {}
            if (saved.some(item => item.url === message.attachment_url)) return showToast("Esta imagen ya está guardada.");
            saved.unshift({ url: message.attachment_url, name: message.attachment_name || "imagen-ip-chat", room: currentRoom || "", savedAt: new Date().toISOString() });
            try {
              localStorage.setItem(key, JSON.stringify(saved.slice(0, 200)));
              showToast("Imagen guardada en IMG GUARDADAS.");
            } catch (_) { showToast("No se pudo guardar. El almacenamiento del navegador está lleno."); }
          });
        }

        const fileLink = document.createElement("a");
        fileLink.className = "message-file";
        fileLink.href = fileUrl;
        fileLink.target = "_blank";
        fileLink.rel = "noopener noreferrer";
        fileLink.textContent = `↗ ${message.attachment_name || "Abrir archivo"}`;
        bubble.appendChild(fileLink);
      }).catch(error => {
        console.warn("Error preparando adjunto:", error);
        attachmentStatus.textContent = "No se pudo abrir este archivo.";
      });
    } else {
      const invalidAttachment = document.createElement("span");
      invalidAttachment.className = "message-file";
      invalidAttachment.textContent = "Adjunto no disponible por seguridad";
      bubble.appendChild(invalidAttachment);
    }
  }

  if (message.reply_to) {
    const original = messageCache.get(message.reply_to);
    const quote = document.createElement("div");
    quote.className = "reply-quote";
    quote.textContent = original
      ? `↪ ${original.sender_name}: ${(original.content || "Archivo").slice(0, 100)}`
      : "↪ Mensaje respondido";
    bubble.prepend(quote);
  }

  const actionBar = document.createElement("div");
  actionBar.className = "message-actions";

  const moreWrap = document.createElement("div");
  moreWrap.className = "message-more-wrap";
  const moreButton = document.createElement("button");
  moreButton.type = "button";
  moreButton.className = "message-more-button";
  moreButton.textContent = "⋮";
  moreButton.setAttribute("aria-label", "Más opciones del mensaje");
  const moreMenu = document.createElement("div");
  moreMenu.className = "message-more-menu hidden";

  const addMenuAction = (label, handler, className = "") => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.addEventListener("click", () => {
      closeFloatingMessageMenu(moreMenu, moreWrap);
      handler();
    });
    moreMenu.appendChild(button);
  };

  addMenuAction("↩ Responder", () => setReplyTarget(message));
  if (ownMessage) {
    if (message.content && !message.attachment_url) {
      addMenuAction("✎ Editar", () => editOwnMessage(message));
    }
    addMenuAction("⌫ Borrar para mí", () => deleteOwnMessage(message));
  } else if (senderUserId) {
    addMenuAction("⚑ Reportar", () => reportUser(message));
  }
  addMenuAction("⚑ Fijar", () => window.ipchatPinRoomMessage?.(message));
  moreButton.addEventListener("click", event => {
    event.stopPropagation();
    const wasOpen = !moreMenu.classList.contains("hidden");
    closeAllFloatingMessageMenus();
    document.querySelectorAll(".ipchat-saved-menu").forEach(menu => menu.classList.add("hidden"));
    if (wasOpen) return;
    moreMenu.classList.remove("hidden");
    moreMenu._ipchatHome = moreWrap;
    moreMenu.classList.add("message-more-menu-floating");
    document.body.appendChild(moreMenu);
    const anchor = moreButton.getBoundingClientRect();
    const menuRect = moreMenu.getBoundingClientRect();
    const menuWidth = menuRect.width || 190;
    const menuHeight = menuRect.height || 180;
    const ownBubbleRect = ownMessage ? bubble.getBoundingClientRect() : null;
    const left = ownMessage && ownBubbleRect
      ? Math.max(12, Math.min(ownBubbleRect.left, window.innerWidth - menuWidth - 12))
      : Math.max(12, Math.min(anchor.right - menuWidth, window.innerWidth - menuWidth - 12));
    const below = anchor.bottom + menuHeight + 12 <= window.innerHeight;
    const top = ownMessage
      ? Math.max(12, anchor.top - menuHeight - 6)
      : (below ? anchor.bottom + 6 : Math.max(12, anchor.top - menuHeight - 6));
    moreMenu.style.left = left + "px";
    moreMenu.style.top = top + "px";
  });
  moreWrap.append(moreButton, moreMenu);

  const reactions = document.createElement("div");
  reactions.className = "message-reactions";
  quickEmojis.forEach((emoji) => {
    const reactionButton = document.createElement("button");
    reactionButton.type = "button";
    reactionButton.textContent = emoji;
    reactionButton.title = "Reaccionar";
    reactionButton.addEventListener("click", () => toggleReaction(message.id, emoji));
    reactions.appendChild(reactionButton);
  });
  const addEmojiButton = document.createElement("button");
  addEmojiButton.type = "button";
  addEmojiButton.className = "message-add-reaction";
  addEmojiButton.textContent = "+";
  addEmojiButton.title = "Elegir otro emoji";
  addEmojiButton.addEventListener("click", () => {
    const emoji = window.prompt("Escribe o pega el emoji que quieres usar:");
    if (!emoji || !emoji.trim()) return;
    const selected = Array.from(emoji.trim()).slice(0, 4).join("");
    toggleReaction(message.id, selected);
  });
  reactions.appendChild(addEmojiButton);
  if (ownMessage) actionBar.append(reactions, moreWrap);
  else actionBar.append(moreWrap, reactions);

  const footer = document.createElement("div");
  footer.className = "message-footer";
  const time = document.createElement("span");
  time.className = "message-time";
  time.textContent = formatTime(message.created_at);
  footer.appendChild(time);
  if (message.edited_at) {
    const edited = document.createElement("span");
    edited.className = "message-edited-label";
    edited.textContent = "· editado";
    footer.appendChild(edited);
  }

  row.append(meta, bubble, footer, actionBar);
  messagesList.appendChild(row);
  applyRoomSearch();
  loadReactionCounts(message.id, reactions);

  // Los avisos antiguos dentro de la página se desactivaron para evitar duplicados.
  // Las notificaciones nuevas se gestionan desde el servicio push (sw.js).

  scrollToBottom();
}


/* =========================================================
   EDITAR Y BORRAR MIS PROPIOS MENSAJES
   ========================================================= */

async function editOwnMessage(message) {
  if (!message?.id || message.sender_user_id !== currentSession?.user?.id) return;
  const row = messagesList.querySelector(`[data-message-id="${message.id}"]`);
  const bubble = row?.querySelector(".message-bubble");
  if (!bubble) return;
  const editor = document.createElement("form");
  editor.className = "ipchat-inline-message-editor";
  const field = document.createElement("textarea");
  field.maxLength = 2000; field.rows = 3; field.value = message.content || "";
  field.setAttribute("aria-label", "Editar mensaje");
  const actions = document.createElement("div"); actions.className = "ipchat-inline-editor-actions";
  const cancel = document.createElement("button"); cancel.type = "button"; cancel.textContent = "Cancelar";
  const save = document.createElement("button"); save.type = "submit"; save.textContent = "Guardar";
  actions.append(cancel, save); editor.append(field, actions); bubble.replaceChildren(editor);
  field.focus(); field.setSelectionRange(field.value.length, field.value.length);
  cancel.addEventListener("click", () => { row.remove(); renderMessage(message, false); });
  editor.addEventListener("submit", async event => {
    event.preventDefault();
    const cleanContent = field.value.trim();
    if (!cleanContent) { showToast("El mensaje no puede quedar vacío."); field.focus(); return; }
    if (cleanContent.length > 2000) { showToast("El mensaje supera 2000 caracteres."); return; }
    if (cleanContent === (message.content || "")) { row.remove(); renderMessage(message, false); return; }
    save.disabled = true; cancel.disabled = true;
    const { data, error } = await db.from("messages")
      .update({ content: cleanContent, edited_at: new Date().toISOString() })
      .eq("id", message.id).eq("sender_user_id", currentSession.user.id).select("*").single();
    if (error || !data) {
      console.error("Error editando mensaje:", error);
      showToast(error?.message ? "No se pudo editar: " + error.message : "No se pudo confirmar la edición.");
      save.disabled = false; cancel.disabled = false; return;
    }
    row.remove(); messageCache.set(data.id, data); renderMessage(data, false); showToast("Mensaje editado.");
  });
}

async function deleteOwnMessage(message) {
  if (!message?.id || message.sender_user_id !== currentSession?.user?.id) return;
  pendingMessageDelete = message;
  const allOption = document.querySelector('input[name="messageDeleteScope"][value="all"]');
  if (allOption) allOption.checked = true;
  messageDeleteModal.classList.remove("hidden");
}

async function performOwnMessageDelete(message, scope) {
  if (!message?.id || message.sender_user_id !== currentSession?.user?.id) return;

  if (scope === "me") {
    const { error } = await db.from("ipchat_hidden_messages").insert({
      message_id: message.id,
      room_code: message.room_code || currentRoom,
      user_id: currentSession.user.id
    });
    if (error && error.code !== "23505") {
      console.error("Error ocultando mensaje para esta cuenta:", error);
      showToast("No se pudo borrar el mensaje solo para ti.");
      return;
    }
    hiddenMessageIds.add(message.id);
    messagesList.querySelector(`[data-message-id="${message.id}"]`)?.remove();
    messageCache.delete(message.id);
    showToast("Mensaje borrado solo para ti.");
    return;
  }

  const { error } = await db
    .from("messages")
    .delete()
    .eq("id", message.id)
    .eq("sender_user_id", currentSession.user.id);

  if (error) {
    console.error("Error borrando mensaje:", error);
    showToast("No se pudo borrar el mensaje para todos.");
    return;
  }

  messagesList.querySelector(`[data-message-id="${message.id}"]`)?.remove();
  messageCache.delete(message.id);
  showToast("Mensaje borrado para todos.");
}

cancelMessageDelete.addEventListener("click", () => {
  pendingMessageDelete = null;
  messageDeleteModal.classList.add("hidden");
});
confirmMessageDelete.addEventListener("click", async () => {
  const message = pendingMessageDelete;
  const scope = document.querySelector('input[name="messageDeleteScope"]:checked')?.value || "all";
  pendingMessageDelete = null;
  messageDeleteModal.classList.add("hidden");
  if (message) await performOwnMessageDelete(message, scope);
});
messageDeleteModal.addEventListener("click", event => {
  if (event.target === messageDeleteModal) {
    pendingMessageDelete = null;
    messageDeleteModal.classList.add("hidden");
  }
});


/* =========================================================
   ENVIAR MENSAJES
   ========================================================= */

/* =========================================================
   IP CHAT — OPTIMIZAR FOTOS PARA MÓVILES
   Convierte imágenes grandes/HEIC compatibles a WebP o JPEG.
   Mantiene los GIF animados sin modificarlos.
   ========================================================= */
async function prepareIpChatImage(file) {
  if (!file?.type?.startsWith("image/") || file.type === "image/gif") return file;

  const supportedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
  if (supportedTypes.has(file.type) && file.size <= 1.5 * 1024 * 1024) return file;

  let source = null;
  let objectUrl = null;

  try {
    if ("createImageBitmap" in window) {
      source = await createImageBitmap(file);
    } else {
      objectUrl = URL.createObjectURL(file);
      source = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("No se pudo leer la imagen."));
        image.src = objectUrl;
      });
    }

    const originalWidth = source.width || source.naturalWidth;
    const originalHeight = source.height || source.naturalHeight;
    if (!originalWidth || !originalHeight) throw new Error("La imagen no tiene dimensiones válidas.");

    const scale = Math.min(1, 1920 / Math.max(originalWidth, originalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(originalWidth * scale));
    canvas.height = Math.max(1, Math.round(originalHeight * scale));

    const context = canvas.getContext("2d", { alpha: true });
    if (!context) throw new Error("No se pudo preparar la imagen.");
    context.drawImage(source, 0, 0, canvas.width, canvas.height);

    let blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", 0.82));
    let extension = "webp";
    if (!blob || blob.type !== "image/webp") {
      blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.84));
      extension = "jpg";
    }
    if (!blob) throw new Error("El navegador no pudo convertir la imagen.");

    const baseName = file.name.replace(/\.[^.]+$/, "") || "foto";
    const optimized = new File([blob], baseName + "." + extension, {
      type: blob.type,
      lastModified: Date.now()
    });

    // Si el original ya está en un formato aceptado y pesa menos, conservarlo.
    if (supportedTypes.has(file.type) && optimized.size >= file.size) return file;
    return optimized;
  } catch (error) {
    const failure = new Error("No se pudo optimizar esta foto. Guárdala como JPG o PNG y vuelve a intentarlo.");
    failure.name = "IpChatImageError";
    throw failure;
  } finally {
    source?.close?.();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}


let roomVoiceRecorder = null;
let roomVoiceStream = null;
let roomVoiceFinalizing = false;

voiceButton?.addEventListener("click", async () => {
  if (roomVoiceFinalizing) return;
  if (roomVoiceRecorder?.state === "recording") {
    voiceButton.disabled = true;
    voiceButton.textContent = "…";
    roomVoiceRecorder.stop();
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    showToast("Este navegador no admite grabación de audio.");
    return;
  }
  const roomAtStart = currentRoom;
  const senderId = currentSession?.user?.id;
  if (!roomAtStart || !senderId || !chatChannel) {
    showToast("Espera a que la sala termine de conectarse.");
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (currentRoom !== roomAtStart || currentSession?.user?.id !== senderId || !chatChannel) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    const mime = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"]
      .find(type => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(stream, mime
      ? { mimeType: mime, audioBitsPerSecond: 32000 }
      : { audioBitsPerSecond: 32000 });
    const chunks = [];
    const startedAt = Date.now();
    roomVoiceRecorder = recorder;
    roomVoiceStream = stream;
    recorder.ondataavailable = event => { if (event.data?.size) chunks.push(event.data); };
    recorder.onstop = async () => {
      roomVoiceFinalizing = true;
      const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      const seconds = Math.max(1, Math.min(90, Math.round((Date.now() - startedAt) / 1000)));
      stream.getTracks().forEach(track => track.stop());
      if (roomVoiceStream === stream) roomVoiceStream = null;
      if (roomVoiceRecorder === recorder) roomVoiceRecorder = null;
      voiceButton.textContent = "🎙️";
      voiceButton.title = "Grabar mensaje de voz";
      voiceButton.setAttribute("aria-label", "Grabar mensaje de voz");
      voiceButton.disabled = false;
      try {
        if (!blob.size || blob.size > 8 * 1024 * 1024) throw new Error("El audio está vacío o supera 8 MB.");
        if (currentRoom !== roomAtStart || currentSession?.user?.id !== senderId) throw new Error("La sala cambió; vuelve a grabar el audio.");
        const ext = blob.type.includes("ogg") ? "ogg" : blob.type.includes("mp4") ? "m4a" : "webm";
        const audioType = blob.type.includes("ogg") ? "audio/ogg" : blob.type.includes("mp4") ? "audio/mp4" : "audio/webm";
        const safePath = roomAtStart + "/" + senderId + "/" + crypto.randomUUID() + "-voice." + ext;
        const { error: uploadError } = await db.storage.from("ipchat-voice").upload(safePath, blob, {
          cacheControl: "3600", contentType: audioType, upsert: false
        });
        if (uploadError) throw uploadError;
        const { data: profile, error: profileError } = await db.from("profiles").select("username").eq("id", senderId).single();
        if (profileError || !profile?.username) {
          await db.storage.from(PRIVATE_FILES_BUCKET).remove([safePath]);
          throw profileError || new Error("No se encontró tu perfil.");
        }
        const { data: saved, error } = await db.from("messages").insert({
          room_code: roomAtStart, sender_id: senderId, sender_user_id: senderId,
          sender_name: profile.username, content: "🎙️ Mensaje de voz (" + seconds + " s)",
          attachment_url: VOICE_ATTACHMENT_PREFIX + safePath,
          attachment_name: "Mensaje de voz (" + seconds + " s)",
          attachment_type: audioType, reply_to: null
        }).select("*").single();
        if (error || !saved?.id) {
          await db.storage.from(PRIVATE_FILES_BUCKET).remove([safePath]);
          throw error || new Error("No se confirmó el envío del audio.");
        }
        renderMessage(saved, true);
        showToast("Mensaje de voz enviado.");
      } catch (error) {
        console.error("Error enviando audio a la sala:", error);
        showToast(error?.message || "No se pudo enviar el audio.");
      } finally {
        roomVoiceFinalizing = false;
      }
    };
    recorder.start(250);
    voiceButton.textContent = "■";
    voiceButton.title = "Detener y enviar audio";
    voiceButton.setAttribute("aria-label", "Detener y enviar audio");
    showToast("Grabando… pulsa ■ para enviar.");
  } catch (error) {
    console.error("No se pudo iniciar el micrófono de sala:", error);
    showToast("No se pudo acceder al micrófono. Revisa el permiso del navegador.");
  }
});

messageForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (isSending) return;
  if (!currentSession?.user?.id || !currentRoom) { showToast("Inicia sesión y entra a una sala antes de enviar."); return; }
  if (!chatChannel) { showToast("La sala todavía se está conectando. Espera un momento e inténtalo de nuevo."); return; }
  const content = messageInput.value.trim();
  let file = fileInput.files[0] || null;
  if (!content && !file) return;
  const allowedFileTypes = new Set([
    "image/jpeg","image/png","image/gif","image/webp","application/pdf","text/plain","application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ]);
  if (file && !file.type.startsWith("image/") && !allowedFileTypes.has(file.type)) {
    showToast("Tipo de archivo no permitido. Usa una imagen, PDF, TXT o DOC/DOCX."); fileInput.value = ""; return;
  }
  isSending = true; sendButton.disabled = true;
  try {
    let attachmentUrl = null, attachmentName = null, attachmentType = null;
    const { data: profile, error: profileError } = await db.from("profiles").select("username").eq("id", currentSession.user.id).single();
    if (profileError || !profile?.username) throw profileError || new Error("No se encontró tu nombre de perfil.");
    currentUser = profile.username;
    if (file?.type?.startsWith("image/")) { setSendingStatus("Optimizando foto..."); file = await prepareIpChatImage(file); }
    if (file && !allowedFileTypes.has(file.type)) throw new Error("Formato de imagen no compatible. Usa JPG, PNG, GIF o WebP.");
    if (file && file.size > 8 * 1024 * 1024) throw new Error("El archivo supera el límite de 8 MB.");
    if (file) {
      setSendingStatus("Subiendo archivo...");
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const filePath = `${currentRoom}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await db.storage.from(PRIVATE_FILES_BUCKET).upload(filePath, file, {
        cacheControl: "3600", contentType: file.type, upsert: false
      });
      if (uploadError) throw uploadError;
      attachmentUrl = PRIVATE_ATTACHMENT_PREFIX + filePath; attachmentName = file.name;
      attachmentType = file.type || "application/octet-stream";
    }
    setSendingStatus("Enviando...");
    const { data: savedMessage, error } = await db.from("messages").insert({
      room_code: currentRoom, sender_id: currentSession.user.id, sender_user_id: currentSession.user.id,
      sender_name: profile.username, content, attachment_url: attachmentUrl, attachment_name: attachmentName,
      attachment_type: attachmentType, reply_to: replyTarget?.id || null
    }).select("*").single();
    if (error) throw error;
    if (!savedMessage?.id) throw new Error("El servidor no confirmó el guardado del mensaje.");
    renderMessage(savedMessage, true);
    messageInput.value = ""; replyTarget = null; replyPreview.classList.add("hidden"); replyText.textContent = "";
    fileInput.value = ""; characterCount.textContent = "0 / 2000"; messageInput.style.height = "auto";
    setSendingStatus(""); messageInput.focus();
  } catch (error) {
    console.error("Error enviando mensaje:", error); setSendingStatus("");
    showToast(error?.name === "IpChatImageError" ? error.message : "No se pudo enviar: " + (error?.message || "intenta otra vez."));
  } finally { isSending = false; sendButton.disabled = false; }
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

  showToast(file.size > 8 * 1024 * 1024 && file.type.startsWith("image/")
    ? "Foto seleccionada: se optimizará al enviarla."
    : `Archivo listo: ${file.name}`);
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
  if (!isCurrentRoomOwner || !currentRoom) return;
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
  if (!isCurrentRoomOwner || !currentRoom || !chatChannel) {
    confirmModal.classList.add("hidden");
    showToast("Solo el propietario puede borrar todo el chat.");
    return;
  }

  confirmClear.disabled = true;
  confirmClear.textContent = "Wait...";

  try {
    const { error } = await db.rpc("clear_room", {
      p_room_code: currentRoom,
      p_client_id: null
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
      "No se pudo borrar. Solo el creador autenticado de una sala nueva puede hacerlo."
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

async function leaveRoom(message = "Has salido de la sala.") {
  // Invalidar cualquier conexión que todavía esté en proceso antes de salir.
  roomConnectionToken++;
  isCurrentRoomOwner = false;
  clearButton.classList.add("hidden");
  confirmModal.classList.add("hidden");
  if (currentSession?.user?.id) {
    localStorage.removeItem(savedRoomStorageKey(currentSession.user.id));
  }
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
  currentRoomHistoryClearedAt = null;

  messagesList.replaceChildren();
  membersList.replaceChildren();
  currentRoomDisplayName = "CHAT ACTUAL";
  updateRoomTitleUI();
  messageCache.clear();
  blockedUserIds.clear();
  replyTarget = null;
  replyPreview.classList.add("hidden");

  messageInput.value = "";
  fileInput.value = "";
  sendingStatus.textContent = "";

  chatApp.classList.add("hidden");
  joinScreen.classList.remove("hidden");

  onlineCount.textContent = "0 online";
  joinError.textContent = "";

  showToast(message);
}


/* =========================================================
   COMPROBAR CONFIGURACIÓN
   ========================================================= */

if (!configurationReady) {
  console.warn(
    "IP CHAT: configura SUPABASE_URL y SUPABASE_ANON_KEY en app.js."
  );
}


// La restauración se inicia al final del archivo, cuando ya existe todo el estado de la aplicación.


// =========================================================
// BUSCADOR, EMOJIS, RESPUESTAS, BLOQUEOS Y REPORTES
// =========================================================

function setReplyTarget(message) {
  replyTarget = message;
  replyText.textContent = `${message.sender_name}: ${(message.content || "Archivo").slice(0, 120)}`;
  replyPreview.classList.remove("hidden");
  messageInput.focus();
}

cancelReply?.addEventListener("click", () => {
  replyTarget = null;
  replyPreview.classList.add("hidden");
  replyText.textContent = "";
});

emojiButton?.addEventListener("click", () => {
  const picker = document.getElementById("ipchatEmojiPicker");
  if (picker) {
    picker.remove();
    return;
  }
  const panel = document.createElement("div");
  panel.id = "ipchatEmojiPicker";
  panel.className = "emoji-picker";
  quickEmojis.forEach((emoji) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = emoji;
    button.addEventListener("click", () => {
      const start = messageInput.selectionStart;
      const end = messageInput.selectionEnd;
      messageInput.setRangeText(emoji, start, end, "end");
      messageInput.dispatchEvent(new Event("input"));
      messageInput.focus();
      panel.remove();
    });
    panel.appendChild(button);
  });
  document.querySelector(".typing-area").prepend(panel);
});
document.addEventListener("pointerdown", event => {
  const panel = document.getElementById("ipchatEmojiPicker");
  if (!panel || event.target.closest("#emojiButton, #ipchatEmojiPicker")) return;
  panel.remove();
}, true);

function applyRoomSearch() {
  const query = messageSearch?.value.trim().toLocaleLowerCase("es") || "";
  messagesList.querySelectorAll(".message-row").forEach(row => {
    const text = row.textContent.toLocaleLowerCase("es");
    const sender = (row.dataset.senderName || "").toLocaleLowerCase("es");
    row.classList.toggle("search-hidden", Boolean(query) && !text.includes(query) && !sender.includes(query));
  });
  document.querySelector(".members-section")?.classList.toggle("searching", Boolean(query));
  membersList.querySelectorAll(".member").forEach(row => {
    const name = (row.dataset.userName || "").toLocaleLowerCase("es");
    row.classList.toggle("search-hidden", Boolean(query) && !name.includes(query));
  });
}
messageSearch?.addEventListener("input", applyRoomSearch);

async function loadBlockedUsers() {
  blockedUserIds.clear();
  try {
    const { data, error } = await db
      .from("user_blocks")
      .select("blocked_id")
      .eq("blocker_id", currentSession.user.id);
    if (error) throw error;
    (data || []).forEach((item) => blockedUserIds.add(item.blocked_id));
  } catch (error) {
    // Un fallo temporal en esta consulta secundaria no debe impedir entrar al chat.
    console.warn("No se pudo actualizar temporalmente la lista de bloqueados:", error);
  }
}

async function blockUser(message) {
  const targetId = message.sender_user_id;
  if (!targetId || targetId === currentSession.user.id) return;
  if (!confirm(`¿Bloquear a ${message.sender_name || "este usuario"}? Sus mensajes dejarán de mostrarse para ti.`)) return;
  const { error } = await db.from("user_blocks").insert({
    blocker_id: currentSession.user.id,
    blocked_id: targetId
  });
  if (error && error.code !== "23505") {
    showToast("No se pudo bloquear al usuario.");
    return;
  }
  blockedUserIds.add(targetId);
  messagesList.querySelectorAll(".message-row").forEach((row) => {
    const item = messageCache.get(row.dataset.messageId);
    if (item?.sender_user_id === targetId) row.remove();
  });
  showToast("Usuario bloqueado.");
}

async function reportUser(message) {
  const reasons = [
    "Acoso o insultos",
    "Amenazas",
    "Spam o publicidad no deseada",
    "Contenido inapropiado",
    "Suplantación de identidad",
    "Otro motivo"
  ];
  const choice = window.prompt("¿Por qué quieres reportar este mensaje?\n\n" +
    reasons.map((reason, index) => (index + 1) + ". " + reason).join("\n") +
    "\n\nEscribe el número del motivo:");
  if (choice === null) return;
  const selected = Number(choice.trim());
  if (!Number.isInteger(selected) || selected < 1 || selected > reasons.length) {
    showToast("Selecciona un motivo válido del 1 al " + reasons.length + ".");
    return;
  }
  const details = window.prompt("Detalles adicionales para el administrador (opcional):") || "";
  const { error } = await db.from("user_reports").insert({
    reporter_id: currentSession.user.id,
    reported_user_id: message.sender_user_id || null,
    room_code: currentRoom,
    message_id: message.id,
    reason: reasons[selected - 1],
    details: details.trim().slice(0, 1000)
  });
  if (error) {
    console.error("Error creando reporte:", error);
    showToast("No se pudo enviar el reporte.");
    return;
  }
  showToast("Reporte enviado al administrador de esta sala.");
}

async function toggleReaction(messageId, emoji) {
  const userId = currentSession.user.id;
  const { data: existing, error: readError } = await db
    .from("message_reactions")
    .select("id")
    .eq("message_id", messageId)
    .eq("user_id", userId)
    .eq("emoji", emoji)
    .maybeSingle();
  if (readError) return showToast("No se pudo consultar la reacción.");
  if (existing) {
    const { error } = await db.from("message_reactions").delete().eq("id", existing.id);
    if (error) return showToast("No se pudo quitar la reacción.");
  } else {
    const { error } = await db.from("message_reactions").insert({
      message_id: messageId, user_id: userId, emoji
    });
    if (error) return showToast("No se pudo guardar la reacción.");
  }
  const row = messagesList.querySelector(`[data-message-id="${messageId}"]`);
  const target = row?.querySelector(".message-reactions");
  if (target) loadReactionCounts(messageId, target);
}

async function loadReactionCounts(messageId, container) {
  const { data, error } = await db
    .from("message_reactions")
    .select("emoji")
    .eq("message_id", messageId);
  if (error || !container.isConnected) return;
  const counts = {};
  (data || []).forEach(({ emoji }) => counts[emoji] = (counts[emoji] || 0) + 1);
  container.querySelectorAll(".reaction-count").forEach((node) => node.remove());
  Object.entries(counts).forEach(([emoji, count]) => {
    const badge = document.createElement("span");
    badge.className = "reaction-count";
    badge.textContent = `${emoji} ${count}`;
    container.appendChild(badge);
  });
}


/* =========================================================
   IP CHAT 2.0 — PERFILES, AVISO DE ESCRITURA Y MÓVILES
   ========================================================= */
let ipchatProfile = { username: currentProfileName || currentUser || "Usuario", avatar_url: null };
const ipchatProfileCache = new Map();
let ipchatProfilesLoadedAt = 0;
let ipchatProfilesLoadPromise = null;
let ipchatTypingTimer = null;
let ipchatLastTypingSent = 0;
let ipchatTypingName = "";
let ipchatTypingHideTimer = null;

function showTypingIndicator(name) {
  const indicator = document.getElementById("ipchatTypingIndicator");
  if (!indicator) return;
  ipchatTypingName = name || "";
  indicator.textContent = name ? name + " está escribiendo…" : "";
  indicator.classList.toggle("visible", Boolean(name));
  clearTimeout(ipchatTypingHideTimer);
  if (name) ipchatTypingHideTimer = setTimeout(() => showTypingIndicator(""), 2600);
}

async function loadIpchatProfiles() {
  if (!db || !currentSession?.user?.id) return;

  // Reutilizar la caché durante un minuto y compartir consultas simultáneas.
  // Así no se vuelve a descargar toda la tabla de perfiles cada vez que se
  // entra a una sala o se reconecta Realtime.
  if (ipchatProfileCache.size && Date.now() - ipchatProfilesLoadedAt < 60_000) {
    const mine = ipchatProfileCache.get(currentSession.user.id);
    if (mine) ipchatProfile = mine;
    refreshVisibleAvatars();
    return;
  }
  if (ipchatProfilesLoadPromise) return ipchatProfilesLoadPromise;

  ipchatProfilesLoadPromise = (async () => {
    const { data, error } = await db.from("profiles").select("id,username,avatar_url");
    if (error) {
      console.warn("No se pudieron cargar los perfiles:", error);
      return;
    }
    ipchatProfileCache.clear();
    (data || []).forEach(profile => ipchatProfileCache.set(profile.id, profile));
    ipchatProfilesLoadedAt = Date.now();
    const mine = ipchatProfileCache.get(currentSession?.user?.id);
    if (mine) ipchatProfile = mine;
    refreshVisibleAvatars();
  })();

  try {
    await ipchatProfilesLoadPromise;
  } finally {
    ipchatProfilesLoadPromise = null;
  }
}

function applyAvatar(element, profile, fallbackName) {
  if (!element) return;
  const url = profile?.avatar_url;
  if (url && isSafeIpChatStorageUrl(url)) {
    element.textContent = "";
    element.style.backgroundImage = `url("${url.replace(/["\\\\\n\r]/g, "")}")`;
    element.classList.add("avatar-photo");
    element.setAttribute("role", "img");
    element.setAttribute("aria-label", fallbackName || profile.username || "Foto de perfil");
  } else {
    element.style.backgroundImage = "";
    element.classList.remove("avatar-photo");
    element.textContent = getInitials(fallbackName || profile?.username || "Usuario");
  }
}

function refreshVisibleAvatars() {
  document.querySelectorAll(".message-row").forEach(row => {
    const message = messageCache.get(row.dataset.messageId);
    const avatar = row.querySelector(".message-avatar");
    if (message && avatar) applyAvatar(avatar, ipchatProfileCache.get(message.sender_user_id), message.sender_name);
  });
  document.querySelectorAll(".member").forEach(row => {
    const avatar = row.querySelector(".member-avatar");
    const memberId = row.dataset.userId;
    if (avatar && memberId) applyAvatar(avatar, ipchatProfileCache.get(memberId), avatar.title);
  });
}

const ipchatOriginalRenderMessage = renderMessage;
renderMessage = function(message, isRealtime = false) {
  ipchatOriginalRenderMessage(message, isRealtime);
  const row = message?.id ? messagesList.querySelector('[data-message-id="' + message.id + '"]') : null;
  const avatar = row?.querySelector(".message-avatar");
  if (avatar) applyAvatar(avatar, ipchatProfileCache.get(message.sender_user_id), message.sender_name);
};

const ipchatOriginalUpdateMembers = updateMembers;
updateMembers = function() {
  ipchatOriginalUpdateMembers();
  if (!chatChannel) return;
  const presence = chatChannel.presenceState();
  Object.values(presence).flat().forEach(connection => {
    const row = [...membersList.children].find(item => item.querySelector(".member-name")?.textContent === (connection.name || "Usuario"));
    if (row && connection.client_id) {
      row.dataset.userId = connection.client_id;
      applyAvatar(row.querySelector(".member-avatar"), ipchatProfileCache.get(connection.client_id), connection.name);
    }
  });
};

function sendTypingState(isTyping) {
  if (!chatChannel || !currentSession?.user) return;
  const now = Date.now();
  if (isTyping && now - ipchatLastTypingSent < 900) return;
  ipchatLastTypingSent = now;
  chatChannel.send({
    type: "broadcast",
    event: "typing",
    payload: { user_id: currentSession.user.id, name: currentUser, is_typing: isTyping }
  }).catch(error => console.debug("Typing broadcast:", error));
}

messageInput.addEventListener("input", () => {
  if (!messageInput.value.trim()) {
    sendTypingState(false);
    clearTimeout(ipchatTypingTimer);
    return;
  }
  sendTypingState(true);
  clearTimeout(ipchatTypingTimer);
  ipchatTypingTimer = setTimeout(() => sendTypingState(false), 1500);
});
messageInput.addEventListener("blur", () => sendTypingState(false));

function createProfileEditor() {
  const button = document.createElement("button");
  button.type = "button";
  button.id = "ipchatProfileButton";
  button.className = "leave-button profile-button";
  button.textContent = "✎ Mi perfil";
  const sidebarBottom = document.querySelector(".sidebar-bottom");
  sidebarBottom?.prepend(button);

  const modal = document.createElement("div");
  modal.id = "ipchatProfileModal";
  modal.className = "modal hidden";
  modal.innerHTML = `
    <section class="modal-card profile-card" role="dialog" aria-modal="true" aria-labelledby="ipchatProfileTitle">
      <button type="button" id="ipchatProfileBack" class="ipchat-profile-back" aria-label="Volver a ajustes">← Volver</button>
      <p class="eyebrow">IP CHAT ACCOUNT</p>
      <h3 id="ipchatProfileTitle">Mi perfil</h3>
      <div class="profile-preview"><span id="ipchatProfileAvatar" class="avatar profile-avatar">U</span></div>
      <label for="ipchatProfileName">NOMBRE VISIBLE</label>
      <input id="ipchatProfileName" type="text" minlength="2" maxlength="24" autocomplete="nickname">
      <label for="ipchatProfilePhoto">FOTO DE PERFIL</label>
      <input id="ipchatProfilePhoto" type="file" accept="image/png,image/jpeg,image/webp">
      <p class="profile-help">Imagen JPG, PNG o WEBP de máximo 2 MB.</p>
      <div class="modal-actions">
        <button type="button" id="ipchatProfileCancel" class="cancel-button">Cancelar</button>
        <button type="button" id="ipchatProfileSave" class="confirm-button">Guardar perfil</button>
      </div>
    </section>`;
  document.body.appendChild(modal);

  button.addEventListener("click", () => {
    $("ipchatProfileName").value = ipchatProfile.username || currentUser;
    applyAvatar($("ipchatProfileAvatar"), ipchatProfile, currentUser);
    modal.classList.remove("hidden");
  });
  $("ipchatProfileCancel").addEventListener("click", () => modal.classList.add("hidden"));
  $("ipchatProfileBack").addEventListener("click", () => modal.classList.add("hidden"));
  modal.addEventListener("click", event => { if (event.target === modal) modal.classList.add("hidden"); });
  $("ipchatProfilePhoto").addEventListener("change", () => {
    const file = $("ipchatProfilePhoto").files[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      showToast("Elige una imagen JPG, PNG o WEBP de máximo 2 MB.");
      $("ipchatProfilePhoto").value = "";
      return;
    }
    const preview = URL.createObjectURL(file);
    $("ipchatProfileAvatar").style.backgroundImage = "url('" + preview + "')";
    $("ipchatProfileAvatar").classList.add("avatar-photo");
    $("ipchatProfileAvatar").textContent = "";
  });
  $("ipchatProfileSave").addEventListener("click", saveIpchatProfile);
}

async function saveIpchatProfile() {
  const saveButton = $("ipchatProfileSave");
  const name = $("ipchatProfileName").value.trim().replace(/\s+/g, " ");
  const file = $("ipchatProfilePhoto").files[0] || null;
  if (name.length < 2 || name.length > 24) return showToast("El nombre debe tener entre 2 y 24 caracteres.");
  saveButton.disabled = true;
  saveButton.textContent = "Guardando…";
  try {
    let avatarUrl = ipchatProfile.avatar_url || null;
    if (file) {
      const path = "avatars/" + currentSession.user.id + "/" + crypto.randomUUID() + "-" + file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const { error: uploadError } = await db.storage.from(STORAGE_BUCKET).upload(path, file, { cacheControl: "3600", upsert: false });
      if (uploadError) throw uploadError;
      avatarUrl = db.storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl;
    }
    const { data, error } = await db.from("profiles").update({ username: name, avatar_url: avatarUrl }).eq("id", currentSession.user.id).select("id,username,avatar_url").single();
    if (error) throw error;
    ipchatProfile = data;
    currentProfileName = data.username;
    currentUser = data.username;
    usernameInput.value = data.username;
    signedInName.textContent = data.username;
    ipchatProfileCache.set(data.id, data);
    if (chatChannel) {
      await chatChannel.track({ name: currentUser, client_id: currentSession.user.id, avatar_url: avatarUrl, joined_at: new Date().toISOString() });
    }
    refreshVisibleAvatars();
    $("ipchatProfileModal").classList.add("hidden");
    $("ipchatProfilePhoto").value = "";
    showToast("Perfil actualizado.");
  } catch (error) {
    console.error("Error guardando perfil:", error);
    showToast(error.message?.includes("duplicate") ? "Ese nombre ya está en uso." : "No se pudo guardar el perfil. Revisa la migración de Supabase.");
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Guardar perfil";
  }
}

let ipchatStorageProtectionAttempted = false;
async function ensureIpChatStorageProtection() {
  if (ipchatStorageProtectionAttempted || !currentSession?.user) return;
  ipchatStorageProtectionAttempted = true;
  try {
    const { data, error } = await db.functions.invoke("ipchat-protect-public-storage", {
      body: {}
    });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || "La protección del almacenamiento no terminó.");
    console.info("IP CHAT: avatares migrados y almacenamiento antiguo cerrado.", data);
  } catch (error) {
    ipchatStorageProtectionAttempted = false;
    console.warn("IP CHAT: la migración de almacenamiento queda pendiente; el chat seguirá funcionando.", error);
  }
}

const ipchatOriginalConnectToRoom = connectToRoom;
connectToRoom = async function(options = {}) {
  // La migración de almacenamiento no debe bloquear la entrada a una sala.
  // Se ejecuta en segundo plano y conserva sus propios avisos si falla.
  ensureIpChatStorageProtection().catch(error => {
    console.warn("IP CHAT: protección de almacenamiento pendiente:", error);
  });
  // Cargar el nombre real del perfil antes de conectar y permitir enviar mensajes.
  const userId = currentSession?.user?.id;
  if (!userId) throw new Error("Inicia sesión para entrar a una sala.");

  const { data: ownProfile, error: profileError } = await db
    .from("profiles")
    .select("id,username,avatar_url")
    .eq("id", userId)
    .maybeSingle();

  if (currentSession?.user?.id !== userId) {
    throw new Error("La sesión cambió. Vuelve a entrar a la sala.");
  }
  if (profileError || !ownProfile?.username) {
    throw new Error("No se pudo cargar tu perfil. Actualiza la página e inténtalo de nuevo.");
  }

  ipchatProfile = ownProfile;
  currentProfileName = ownProfile.username;
  currentUser = ownProfile.username;
  usernameInput.value = ownProfile.username;
  ipchatProfileCache.set(userId, ownProfile);

  // La lista completa solo alimenta los avatares. No debe impedir entrar
  // cuando la consulta tarda o falla; el perfil propio ya está validado.
  loadIpchatProfiles().catch(error => {
    console.warn("No se pudieron actualizar los avatares:", error);
  });

  const me = ownProfile;
  ipchatProfile = me;
  currentProfileName = me.username;
  currentUser = me.username;

  // El canal ya registra la presencia una sola vez al recibir SUBSCRIBED.
  // No repetir track aquí: un segundo track podía rechazar la entrada después
  // de que Realtime ya hubiera conectado y provocar el reinicio del formulario.
  await ipchatOriginalConnectToRoom(options);

  // La conexión de la sala ya quedó establecida. La limpieza del indicador
  // de escritura es secundaria: nunca debe convertir una conexión correcta
  // en un fallo que devuelva al usuario al formulario.
  try {
    showTypingIndicator("");
  } catch (error) {
    console.warn("IP CHAT: no se pudo limpiar el indicador de escritura al entrar:", error);
  }
};

createProfileEditor();

// Clave pública VAPID: se añadirá aquí después de generar las claves del servidor.
const IPCHAT_VAPID_PUBLIC_KEY = "BEUJ3t6VqIu3x6Mygr5bn0lz1wlfEhMIcvG9Istww2W-C4GPglCSFPpgqxB6ktm1r-XraAe_nUCSyjKoOdLyl5A";

const notificationButton = document.createElement("button");
notificationButton.type = "button";
notificationButton.id = "ipchatNotificationButton";
notificationButton.className = "leave-button notification-button";
notificationButton.textContent = "🔔 Configurar avisos";
notificationButton.setAttribute("aria-label", "Configurar notificaciones push");
document.querySelector(".sidebar-bottom")?.append(notificationButton);

function vapidKeyToBytes(base64String) {
  const padding = "=".repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return Uint8Array.from([...raw].map(char => char.charCodeAt(0)));
}

async function refreshNotificationButton() {
  const supported = "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    window.isSecureContext;
  if (!supported) {
    notificationButton.textContent = "Avisos no disponibles";
    notificationButton.disabled = true;
    return;
  }
  if (Notification.permission === "denied") {
    notificationButton.textContent = "Avisos bloqueados";
    notificationButton.disabled = true;
    return;
  }
  notificationButton.disabled = false;
  if (IPCHAT_VAPID_PUBLIC_KEY.startsWith("PEGA_AQUI")) {
    notificationButton.textContent = "🔔 Preparar avisos";
    return;
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration("./");
    const subscription = await registration?.pushManager.getSubscription();
    notificationButton.textContent = subscription
      ? "🔔 Avisos push configurados"
      : "🔔 Activar avisos push";
  } catch (_) {
    notificationButton.textContent = "🔔 Activar avisos push";
  }
}

async function configureIpchatPush() {
  if (!currentSession?.user?.id) {
    showToast("Inicia sesión para configurar tus avisos.");
    return;
  }
  if (!( "Notification" in window) || !( "serviceWorker" in navigator) || !( "PushManager" in window)) {
    showToast("Este navegador no admite notificaciones push.");
    return;
  }
  if (Notification.permission === "denied") {
    showToast("Permite las notificaciones desde los ajustes del navegador.");
    return;
  }
  if (IPCHAT_VAPID_PUBLIC_KEY.startsWith("PEGA_AQUI")) {
    showToast("La base de notificaciones ya está preparada; falta configurar las claves seguras del servidor.");
    return;
  }

  notificationButton.disabled = true;
  notificationButton.textContent = "CONFIGURANDO...";
  try {
    // Solicitar permiso directamente desde el clic del usuario.
    const permission = Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();
    if (permission !== "granted") {
      console.warn("IP CHAT diagnóstico de permisos push:", {
        permission,
        secureContext: window.isSecureContext,
        origin: window.location.origin,
        userAgent: navigator.userAgent
      });
      if (permission === "denied") {
        throw new Error("Chrome informa que las notificaciones están BLOQUEADAS para IP CHAT. Revisa el permiso de este sitio en Chrome.");
      }
      if (permission === "default") {
        throw new Error("Chrome no concedió el permiso y dejó la solicitud en estado PENDIENTE. No se recibió autorización.");
      }
      throw new Error("Chrome devolvió un permiso inesperado: " + String(permission));
    }

    const registration = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
    await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: vapidKeyToBytes(IPCHAT_VAPID_PUBLIC_KEY)
      });
    }

    const data = subscription.toJSON();
    const { error } = await db.from("ipchat_push_subscriptions").upsert({
      user_id: currentSession.user.id,
      endpoint: data.endpoint,
      p256dh: data.keys?.p256dh,
      auth: data.keys?.auth,
      user_agent: navigator.userAgent,
      updated_at: new Date().toISOString()
    }, { onConflict: "endpoint" });
    if (error) throw error;

    showToast("¡Avisos push activados en este dispositivo!");
  } catch (error) {
    console.error("Error configurando Web Push:", error);
    showToast(error?.message || "No se pudieron activar los avisos push.");
  } finally {
    await refreshNotificationButton();
  }
}

notificationButton.addEventListener("click", configureIpchatPush);
refreshNotificationButton();

const typingIndicator = document.createElement("div");
typingIndicator.id = "ipchatTypingIndicator";
typingIndicator.className = "typing-indicator";
typingIndicator.setAttribute("aria-live", "polite");
document.querySelector(".typing-area")?.prepend(typingIndicator);


/* =========================================================
   IP CHAT 2.0 — PRESENCIA: EN LÍNEA Y DESCONECTADO
   ========================================================= */
let ipchatRoomMembers = [];

async function loadIpchatRoomMembers() {
  if (!currentRoom || !currentSession?.user) return;
  const { data, error } = await db.rpc("ipchat_room_member_list", {
    p_room_code: currentRoom
  });
  if (error) {
    console.warn("No se pudo cargar la lista de integrantes:", error);
    showToast("No se pudo cargar el estado de los integrantes. Ejecuta la migración de presencia en Supabase.");
    return;
  }
  ipchatRoomMembers = (data || []).map(member => ({
    id: member.member_id,
    name: member.member_name || "Usuario"
  }));
  updateMembers();
}

const ipchatPresenceOriginalUpdateMembers = updateMembers;
updateMembers = function() {
  if (!chatChannel) return;
  if (!ipchatRoomMembers.length) {
    ipchatPresenceOriginalUpdateMembers();
    return;
  }

  const presence = chatChannel.presenceState();
  const onlineById = new Map();

  Object.values(presence).flat().forEach(connection => {
    if (connection.client_id) {
      onlineById.set(connection.client_id, connection);
    }
  });

  membersList.replaceChildren();
  let onlineTotal = 0;

  ipchatRoomMembers.forEach(member => {
    const connection = onlineById.get(member.id);
    const isOnline = Boolean(connection);
    if (isOnline) onlineTotal++;

    const profile = ipchatProfileCache.get(member.id);
    const displayName = profile?.username || connection?.name || member.name || "Usuario";

    const row = document.createElement("div");
    row.className = "member";
    row.dataset.userId = member.id;

    const avatar = document.createElement("span");
    avatar.className = "avatar member-avatar";
    avatar.title = displayName;
    applyAvatar(avatar, profile, displayName);

    const name = document.createElement("span");
    name.className = "member-name";
    name.textContent = displayName;

    const statusDot = document.createElement("span");
    statusDot.className = "member-presence-dot " + (isOnline ? "online" : "offline");
    statusDot.title = isOnline ? "En línea" : "Desconectado";
    statusDot.setAttribute("aria-label", statusDot.title);

    const statusLabel = document.createElement("span");
    statusLabel.className = "member-status-label " + (isOnline ? "online" : "offline");
    statusLabel.textContent = isOnline ? "En línea" : "Desconectado";

    row.append(avatar, name, statusDot, statusLabel);

    if (member.id === currentSession?.user?.id) {
      const you = document.createElement("span");
      you.className = "you-label";
      you.textContent = "(tú)";
      row.appendChild(you);
    }

    membersList.appendChild(row);
  });

  onlineCount.textContent = onlineTotal + " en línea";
};

const ipchatPresenceOriginalConnect = connectToRoom;
connectToRoom = async function(options = {}) {
  // La lista de integrantes es secundaria y no debe retrasar la apertura.
  await ipchatPresenceOriginalConnect(options);
  loadIpchatRoomMembers().catch(error => {
    console.warn("No se pudo actualizar la lista de integrantes:", error);
  });
};

const ipchatPresenceOriginalLeave = leaveRoom;
leaveRoom = async function(message) {
  await ipchatPresenceOriginalLeave(message);
  ipchatRoomMembers = [];
};


// Compartido entre el menú móvil y el centro de funciones.
const featureCounterNodes = {};

/* =========================================================
   IP CHAT 2.0 — MENÚ MÓVIL ORGANIZADO
   ========================================================= */
(() => {
  const chatApp = document.getElementById("chatApp");
  const sidebar = chatApp?.querySelector(".sidebar");
  const header = chatApp?.querySelector(".chat-header");
  if (!chatApp || !sidebar || !header) return;

  const brand = sidebar.querySelector(".brand");
  const roomSection = sidebar.querySelector(".sidebar-section");
  const membersSection = sidebar.querySelector(".members-section");
  const footer = sidebar.querySelector(".sidebar-bottom");
  const chatTools = header.querySelector(".chat-tools");
  const headerInfo = header.querySelector(":scope > div");
  const clearHistoryButton = document.getElementById("clearButton");
  if (!brand || !roomSection || !membersSection || !footer || !chatTools || !headerInfo) return;

  // La búsqueda se ubica en la barra lateral, entre ROOM y el contador en línea.
  const searchInput = chatTools.querySelector("#messageSearch");
  const onlineStatus = roomSection.querySelector(".online-status");
  if (searchInput && onlineStatus) {
    chatTools.replaceChildren(searchInput);
    roomSection.insertBefore(chatTools, onlineStatus);
  }
  // El botón de borrar historial solo se muestra dentro de Ajustes.
  if (clearHistoryButton) {
    clearHistoryButton.textContent = "🗑 Borrar historial";
    clearHistoryButton.setAttribute("aria-label", "Borrar el historial de esta sala");
    clearHistoryButton.classList.add("sidebar-clear-history", "hidden");
  }

  // Encabezado propio del panel, con cierre visible.
  const menuHead = document.createElement("div");
  menuHead.className = "mobile-drawer-head";
  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "mobile-drawer-close";
  closeButton.textContent = "×";
  closeButton.setAttribute("aria-label", "Cerrar menú");
  menuHead.append(brand, closeButton);
  sidebar.insertBefore(menuHead, sidebar.firstChild);

  // Secciones con jerarquía visual clara.
  roomSection.classList.add("mobile-drawer-room");
  membersSection.classList.add("mobile-drawer-members");

  // Navegación principal: todas las funciones viven en el mismo menú.
  const featureSection = document.createElement("section");
  featureSection.className = "mobile-drawer-features";
  const featureTitle = document.createElement("p");
  featureTitle.className = "mobile-drawer-section-title";
  featureTitle.textContent = "IP CHAT";
  featureSection.appendChild(featureTitle);
  [
    ["private", "💬  Privados"],
    ["pinned", "📌  Mensajes fijados"],
    ["admins", "🛡️  Administradores"],
    ["settings", "⚙️  Ajustes"]
  ].forEach(([key, label]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "mobile-drawer-feature-button";
    if (["private","pinned"].includes(key)) {
      const badge = document.createElement("span"); badge.className = "ipchat-report-count-badge hidden"; badge.textContent = "0";
      button.append(badge, document.createTextNode(label)); featureCounterNodes[key] = [...(featureCounterNodes[key] || []), badge];
    } else if (key === "admins") {
      const shield = document.createElement("span");
      shield.textContent = "🛡️";
      const count = document.createElement("span");
      count.id = "ipchatMobileAdminReportBadge";
      count.className = "ipchat-report-count-badge hidden";
      count.setAttribute("aria-label", "Reportes recibidos");
      const title = document.createElement("span");
      title.textContent = "Administradores";
      button.append(shield, count, title);
    } else {
      button.textContent = label;
    }
    button.addEventListener("click", () => {
      closeMenu();
      window.ipchatOpenFeatureTab?.(key);
    });
    featureSection.appendChild(button);
  });
  // La navegación IP CHAT ocupa exactamente el espacio del bloque de cuenta
  // retirado: dentro del pie del menú lateral, sin duplicar opciones.
  footer.classList.add("mobile-drawer-footer");
  footer.prepend(featureSection);

  // Perfil, avisos, borrado y salida siguen disponibles desde Ajustes cuando corresponde.

  const menuButton = document.createElement("button");
  menuButton.type = "button";
  menuButton.id = "ipchatMobileMenuButton";
  menuButton.className = "mobile-menu-button";
  menuButton.textContent = "☰";
  menuButton.setAttribute("aria-label", "Abrir menú");
  menuButton.setAttribute("aria-expanded", "false");
  menuButton.setAttribute("aria-controls", "ipchatMobileSidebar");
  sidebar.id = "ipchatMobileSidebar";
  sidebar.setAttribute("aria-label", "Información y opciones de IP CHAT");
  header.prepend(menuButton);
  const roomInfoButton = header.querySelector(".ipchat-room-info-button");
  if (roomInfoButton) header.appendChild(roomInfoButton);

  // El acceso a Privados permanece dentro del menú de funciones; no ocupa el encabezado.

  const backdrop = document.createElement("button");
  backdrop.type = "button";
  backdrop.id = "ipchatMobileMenuBackdrop";
  backdrop.className = "mobile-menu-backdrop";
  backdrop.setAttribute("aria-label", "Cerrar menú");
  backdrop.tabIndex = -1;
  chatApp.appendChild(backdrop);

  const isMobile = () => window.matchMedia("(max-width: 700px)").matches;
  const closeMenu = () => {
    chatApp.classList.remove("mobile-menu-open");
    // Restaurar un único disparador al cerrar el panel.
    chatApp.querySelectorAll("#ipchatMobileMenuButton, .mobile-menu-button").forEach(node => {
      if (node !== menuButton) node.remove();
    });
    if (!menuButton.isConnected) header.insertBefore(menuButton, header.firstChild);
    menuButton.hidden = false;
    menuButton.removeAttribute("hidden");
    menuButton.setAttribute("aria-expanded", "false");
  };
  const openMenu = () => {
    if (!isMobile()) return;
    chatApp.classList.add("mobile-menu-open");
    menuButton.setAttribute("aria-expanded", "true");
    // Quitar cualquier copia del botón, no solamente la instancia que abrió el panel.
    chatApp.querySelectorAll("#ipchatMobileMenuButton, .mobile-menu-button").forEach(node => node.remove());
    menuButton.remove();
  };

  menuButton.addEventListener("click", () => {
    chatApp.classList.contains("mobile-menu-open") ? closeMenu() : openMenu();
  });
  closeButton.addEventListener("click", closeMenu);
  backdrop.addEventListener("click", closeMenu);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeMenu();
  });
  window.addEventListener("resize", () => {
    if (!isMobile()) closeMenu();
  });
  sidebar.addEventListener("click", event => {
    if (event.target.closest("#leaveButton, #sidebarSignOut, #clearButton")) closeMenu();
  });
})();


/* =========================================================
   IP CHAT 2.0 — CENTRO DE FUNCIONES AVANZADAS
   Mensajes privados, fijados, lectura, preferencias y exportación.
   ========================================================= */
(() => {
  if (!db) return;
  let featureModal;
  let featureView;
  let activeFeatureTab = "private";
  let dmConversationId = null;
  let dmChannel = null;
  let dndEnabled = false;
  let currentTheme = "dark";
  let dmPeer = null;
  let adminReportBadge = null;
  let activeAdminSection = 'admins';
  window.ipchatRefreshReportBadge = async () => {
    const roomCode = currentRoom;
    const mobileBadge = document.getElementById("ipchatMobileAdminReportBadge");
    if (!roomCode || !currentSession?.user?.id) {
      [mobileBadge, adminReportBadge].filter(Boolean).forEach(badge => badge.classList.add("hidden"));
      return;
    }
    const userId = currentSession.user.id;
    const { data: access, error: accessError } = await db.from("rooms")
      .select("owner_user_id,successor_user_id").eq("room_code", roomCode).maybeSingle();
    if (accessError || currentRoom !== roomCode) return;
    const isAdmin = access && (access.owner_user_id === userId || access.successor_user_id === userId);
    let count = 0;
    if (isAdmin) {
      const viewedAt = localStorage.getItem("ipchat:reports-viewed:" + userId + ":" + roomCode);
      let query = db.from("user_reports").select("id", { count: "exact", head: true }).eq("room_code", roomCode);
      if (viewedAt) query = query.gt("created_at", viewedAt);
      const result = await query;
      if (result.error || currentRoom !== roomCode) return;
      count = result.count || 0;
    }
    [mobileBadge, adminReportBadge].filter(Boolean).forEach(badge => {
      badge.textContent = count > 99 ? "99+" : String(count);
      badge.classList.toggle("hidden", count === 0);
    });
  };

  async function markFeatureRead(feature, scopeId) {
    const userId = currentSession?.user?.id;
    if (!userId || !scopeId) return;
    const now = new Date().toISOString();
    const result = await db.from("ipchat_feature_reads").upsert({ user_id: userId, feature, scope_id: String(scopeId), last_read_at: now, updated_at: now }, { onConflict: "user_id,feature,scope_id" });
    if (result.error) console.warn("No se pudo actualizar lectura:", result.error);
    refreshFeatureCounters();
  }
  async function refreshFeatureCounters() {
    const userId = currentSession?.user?.id;
    const roomCode = currentRoom;
    const setCount = (key, value) => (featureCounterNodes[key] || []).forEach(node => { const count = Math.max(0, Number(value) || 0); node.textContent = count > 99 ? "99+" : String(count); node.classList.toggle("hidden", count === 0); });
    if (!userId) { ["private","pinned"].forEach(key => setCount(key, 0)); return; }
    try {
      const pairResult = await db.from("ipchat_conversations").select("id").or("user_one.eq." + userId + ",user_two.eq." + userId).limit(100);
      if (pairResult.error) throw pairResult.error;
      const ids = (pairResult.data || []).map(pair => pair.id);
      let privateCount = 0;
      if (ids.length) {
        const results = await Promise.all([
          db.from("ipchat_feature_reads").select("scope_id,last_read_at").eq("user_id", userId).eq("feature", "private").in("scope_id", ids),
          db.from("ipchat_dm_messages").select("conversation_id,sender_id,created_at").in("conversation_id", ids).neq("sender_id", userId).limit(1000)
        ]);
        if (results[0].error || results[1].error) throw results[0].error || results[1].error;
        const markers = new Map((results[0].data || []).map(row => [row.scope_id, Date.parse(row.last_read_at)]));
        privateCount = (results[1].data || []).filter(row => Date.parse(row.created_at) > (markers.get(row.conversation_id) || 0)).length;
      }
      setCount("private", privateCount);
      let pinnedCount = 0;
      if (roomCode) {
        const result = await db.from("ipchat_pinned_messages").select("id", { count: "exact", head: true }).eq("room_code", roomCode).eq("pinned_by", userId);
        if (result.error) throw result.error;
        pinnedCount = result.count || 0;
      }
      setCount("pinned", pinnedCount);
    } catch (error) { console.warn("No se pudieron actualizar contadores:", error); }
  }
  const safeText = value => String(value ?? "");
  const create = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function ensureFeatureModal() {
    if (featureModal) return;
    featureModal = create("section", "ipchat-feature-modal hidden");
    featureModal.id = "ipchatFeatureModal";
    featureModal.setAttribute("role", "dialog");
    featureModal.setAttribute("aria-modal", "true");
    featureModal.setAttribute("aria-label", "Funciones de IP CHAT");

    const card = create("div", "ipchat-feature-card");
    const head = create("header", "ipchat-feature-head");
    const title = create("strong", "", "CENTRO IP CHAT");
    const close = create("button", "ipchat-feature-close", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Cerrar");
    close.addEventListener("click", closeFeatureModal);
    head.append(title, close);

    const navWrap = create("div", "ipchat-feature-navigation");
    const menuButton = create("button", "ipchat-feature-menu-button", "☰");
    menuButton.type = "button";
    menuButton.setAttribute("aria-label", "Abrir menú de IP CHAT");
    menuButton.setAttribute("aria-expanded", "false");
    const tabs = create("nav", "ipchat-feature-tabs hidden");
    [["private","💬 Privados"],["pinned","📌 Mensajes fijados"],["admins","🛡️ Administradores"],["settings","Ajustes"]].forEach(([key,label]) => {
      const tab = create("button", "", label);
      tab.type = "button";
      tab.dataset.tab = key;
      if (["private","pinned"].includes(key)) { const badge = create("span", "ipchat-report-count-badge hidden", "0"); tab.appendChild(badge); featureCounterNodes[key] = [...(featureCounterNodes[key] || []), badge]; }
      if (key === "admins") { adminReportBadge = create("span", "ipchat-report-count-badge hidden", ""); tab.appendChild(adminReportBadge); }
      tab.addEventListener("click", () => {
        // Si esta sección ya está abierta, no volver a construirla ni repetir
        // sus consultas. Las demás secciones se cargan al seleccionarlas.
        if (activeFeatureTab !== key) renderFeatureTab(key);
        tabs.classList.add("hidden");
        menuButton.setAttribute("aria-expanded", "false");
      });
      tabs.appendChild(tab);
    });
    menuButton.addEventListener("click", () => {
      const opened = !tabs.classList.contains("hidden");
      tabs.classList.toggle("hidden", opened);
      menuButton.setAttribute("aria-expanded", String(!opened));
    });
    navWrap.append(menuButton, tabs);
    featureView = create("div", "ipchat-feature-view");
    // El menú debe estar dentro de la tarjeta para que se pueda abrir
    // la navegación a Privados, Voz, Fijados, Administradores y Ajustes.
    card.append(head, navWrap, featureView);
    featureModal.appendChild(card);
    featureModal.addEventListener("click", event => {
      if (event.target === featureModal) closeFeatureModal();
    });
    document.body.appendChild(featureModal);
  }

  function openFeatureModal(tab = "private") {
    ensureFeatureModal();
    featureModal.classList.remove("hidden");
    renderFeatureTab(tab);
  }

  window.ipchatOpenPrivateHome = () => openFeatureModal("private");
  window.ipchatOpenFeatureTab = tab => {
    if (["private", "pinned", "admins", "settings"].includes(tab)) {
      openFeatureModal(tab);
    }
  };

  function closeFeatureModal() {
    featureModal?.classList.add("hidden");
  }

  function renderFeatureTab(tab) {
    // Invalida consultas pendientes de la pestaña anterior para que
    // ninguna respuesta tardía pinte contenido encima de otra sección.
    roomAdminRenderToken++;
    pinnedRenderToken++;
    activeFeatureTab = tab;
    refreshFeatureCounters();
    featureView.style.visibility = "";
    featureView.removeAttribute("aria-busy");
    if (tab === "admins") activeAdminSection = "admins";
    featureView.replaceChildren();
    featureModal.querySelectorAll("[data-tab]").forEach(button => {
      button.classList.toggle("active", button.dataset.tab === tab);
    });
    const renderers = {
      private: renderPrivateHome,
      pinned: renderPinnedMessages,
      admins: renderRoomAdmins,
      settings: renderFeatureSettings
    };
    try {
      const pendingRender = renderers[tab]?.();
      if (pendingRender && typeof pendingRender.then === "function") {
        pendingRender.catch(error => {
          console.error("Error cargando la sección " + tab + ":", error);
          if (activeFeatureTab === tab) {
            featureView.appendChild(create(
              "p",
              "ipchat-feature-error",
              "Esta sección no pudo cargarse. Vuelve a intentarlo."
            ));
          }
        });
      }
    } catch (error) {
      console.error("Error abriendo la sección " + tab + ":", error);
      featureView.appendChild(create(
        "p",
        "ipchat-feature-error",
        "Esta sección no pudo abrirse. Vuelve a intentarlo."
      ));
    }
  }


  let privateAccessUnlocked = false;
  function makePrivatePasswordField(placeholder) {
    const wrap = create("div", "ipchat-password-field");
    const input = create("input", "ipchat-feature-input");
    input.type = "password";
    input.minLength = 1;
    input.maxLength = 8;
    input.autocomplete = "off";
    input.inputMode = "text";
    input.placeholder = placeholder;
    const eye = create("button", "ipchat-password-eye", "◉");
    eye.type = "button";
    eye.title = "Mostrar contraseña";
    eye.setAttribute("aria-label", "Mostrar contraseña");
    eye.setAttribute("aria-pressed", "false");
    eye.addEventListener("click", () => {
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      eye.textContent = visible ? "◎" : "◉";
      eye.title = visible ? "Ocultar contraseña" : "Mostrar contraseña";
      eye.setAttribute("aria-label", eye.title);
      eye.setAttribute("aria-pressed", String(visible));
      input.focus();
    });
    wrap.append(input, eye);
    return { wrap, input };
  }

  async function ensurePrivateAccess(onUnlocked = null) {
    if (privateAccessUnlocked) return true;
    featureView.replaceChildren();
    const privateCodeButton = create("button", "ipchat-feature-user ipchat-settings-action", "🔒 Cambiar clave privada");
    privateCodeButton.type = "button";
    privateCodeButton.addEventListener("click", () => renderPrivateCodeSettings());
    const heading = create("h3", "", "Tus conversaciones");
    const note = create("p", "ipchat-feature-note", "Esta sección está protegida. Configura una clave personal o escribe la que ya creaste.");
    const form = create("form", "ipchat-private-lock-form");
    const passwordField = makePrivatePasswordField("Clave privada (máximo 8 caracteres)");
    const input = passwordField.input;
    const confirmField = makePrivatePasswordField("Repite la clave (máximo 8 caracteres)");
    confirmField.wrap.classList.add("hidden");
    const confirm = confirmField.input;
    const submit = create("button", "ipchat-feature-send", "Desbloquear privados");
    submit.type = "submit";
    const status = create("p", "ipchat-feature-note", "Comprobando la protección…");
    submit.disabled = true;
    form.append(passwordField.wrap, confirmField.wrap, submit); featureView.append(heading, note, form, status);
    const { data: isSet, error: statusError } = await db.rpc("ipchat_private_code_is_set");
    if (statusError) { submit.disabled = false; status.textContent = "No se pudo comprobar la protección. Inténtalo de nuevo."; return false; }
    submit.disabled = false;
    status.textContent = "";
    confirmField.wrap.classList.toggle("hidden", Boolean(isSet));
    submit.textContent = isSet ? "Desbloquear privados" : "Crear clave privada";
    note.textContent = isSet
      ? "Escribe tu clave personal para acceder a tus chats privados y a tu sala guardada."
      : "Crea una clave personal de hasta 8 caracteres. Puedes usar letras, números o ambos.";
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const code = input.value;
      if (code.length < 1 || code.length > 8) { status.textContent = "La clave debe tener entre 1 y 8 caracteres."; return; }
      submit.disabled = true;
      if (isSet) {
        const { data: valid, error } = await db.rpc("ipchat_verify_private_access_code", { p_code: code });
        submit.disabled = false;
        if (error || valid !== true) { status.textContent = "La clave no es correcta. Vuelve a intentarlo."; input.value = ""; input.focus(); return; }
      } else {
        if (code !== confirm.value) { submit.disabled = false; status.textContent = "Las claves no coinciden."; confirm.focus(); return; }
        const { error } = await db.rpc("ipchat_set_private_access_code", { p_code: code });
        submit.disabled = false;
        if (error) { status.textContent = error.message || "No se pudo guardar la clave."; return; }
      }
      privateAccessUnlocked = true;
      if (typeof onUnlocked === "function") {
        await onUnlocked();
      } else {
        await renderPrivateHome();
      }
    });
    return false;
  }

  async function clearDmHistoryForMe(conversationId, options = {}) {
    const userId = currentSession?.user?.id;
    if (!userId || !conversationId) return false;
    const { data: rows, error: loadError } = await db.from("ipchat_dm_messages")
      .select("id").eq("conversation_id", conversationId).limit(5000);
    if (loadError) {
      console.error("No se pudo cargar el historial privado:", loadError);
      showToast("No se pudo preparar el borrado del historial.");
      return false;
    }
    const hiddenRows = (rows || []).map(item => ({ message_id: item.id, user_id: userId }));
    if (hiddenRows.length) {
      const { error } = await db.from("ipchat_dm_hidden_messages")
        .upsert(hiddenRows, { onConflict: "message_id,user_id", ignoreDuplicates: true });
      if (error) {
        console.error("No se pudo ocultar el historial privado:", error);
        showToast("No se pudo borrar el historial. No se eliminó ningún mensaje.");
        return false;
      }
    }
    if (conversationId === dmConversationId) {
      hiddenRows.forEach(item => dmHiddenMessageIds.add(item.message_id));
      document.querySelectorAll("#ipchatDmMessages .ipchat-dm-row").forEach(row => row.remove());
      dmMessageCache.clear();
    }
    if (!options.silent) showToast("Historial borrado solo para ti.");
    return true;
  }

  async function hideDmConversationForMe(conversationId) {
    const userId = currentSession?.user?.id;
    if (!userId || !conversationId) return false;
    const { error } = await db.from("ipchat_hidden_dm_conversations")
      .upsert({ conversation_id: conversationId, user_id: userId }, { onConflict: "conversation_id,user_id", ignoreDuplicates: true });
    if (error) {
      console.error("No se pudo ocultar la conversación:", error);
      showToast("No se pudo ocultar esta conversación.");
      return false;
    }
    return true;
  }

  async function restoreDmConversationForMe(conversationId) {
    const userId = currentSession?.user?.id;
    if (!userId || !conversationId) return false;
    const { data: rows, error: rowsError } = await db.from("ipchat_dm_messages")
      .select("id").eq("conversation_id", conversationId).limit(5000);
    if (rowsError) {
      console.error("No se pudieron recuperar los mensajes privados:", rowsError);
      showToast("No se pudo recuperar la conversación.");
      return false;
    }
    const messageIds = (rows || []).map(row => row.id);
    if (messageIds.length) {
      const { error: restoreMessagesError } = await db.from("ipchat_dm_hidden_messages")
        .delete().eq("user_id", userId).in("message_id", messageIds);
      if (restoreMessagesError) {
        console.error("No se pudieron restaurar los mensajes privados:", restoreMessagesError);
        showToast("No se pudieron restaurar los mensajes.");
        return false;
      }
    }
    const { error } = await db.from("ipchat_hidden_dm_conversations")
      .delete().eq("conversation_id", conversationId).eq("user_id", userId);
    if (error) {
      console.error("No se pudo restaurar la conversación:", error);
      showToast("No se pudo quitar el ocultamiento de la conversación.");
      return false;
    }
    return true;
  }

  async function renderPrivateHome() {
    if (!(await ensurePrivateAccess())) return;
    featureView.replaceChildren();
    const privateCodeButton = create("button", "ipchat-feature-user ipchat-settings-action", "🔒 Cambiar clave privada");
    privateCodeButton.type = "button";
    privateCodeButton.addEventListener("click", () => renderPrivateCodeSettings());
    const heading = create("h3", "", "Tus conversaciones");
    const note = create("p", "ipchat-feature-note", "Tus chats privados y la sala que tienes guardada, juntos en un solo lugar.");
    const search = create("input", "ipchat-feature-input");
    search.type = "search";
    search.placeholder = "Buscar usuario por nombre…";
    search.maxLength = 24;
    const roomsHeading = create("h4", "ipchat-home-section-title", "SALAS");
    const rooms = create("div", "ipchat-feature-results");
    const privateHeading = create("h4", "ipchat-home-section-title", "MENSAJES PRIVADOS");
    const conversations = create("div", "ipchat-feature-results");

    const resultsHeading = create("h4", "ipchat-home-section-title", "BUSCAR PERSONAS");
    const results = create("div", "ipchat-feature-results");
    featureView.append(privateCodeButton, heading, note, search, roomsHeading, rooms, privateHeading, conversations, resultsHeading, results);

    const userId = currentSession?.user?.id;
    const savedRoom = userId ? localStorage.getItem(savedRoomStorageKey(userId)) : "";
    const roomCode = (currentRoom || savedRoom || "").trim().toUpperCase();
    if (roomCode && /^[A-Z0-9-]{4,12}$/.test(roomCode)) {
      const roomButton = create("button", "ipchat-feature-user ipchat-home-room");
      const avatar = create("span", "ipchat-feature-avatar", "#");
      const details = create("span", "ipchat-home-conversation-details");
      details.append(create("strong", "", "Sala " + roomCode), create("small", "", currentRoom === roomCode ? "Sala abierta ahora" : "Última sala guardada"));
      roomButton.append(avatar, details, create("span", "ipchat-home-open-label", "Abrir →"));
      roomButton.addEventListener("click", () => closeFeatureModal());
      rooms.appendChild(roomButton);
    } else {
      rooms.appendChild(create("p", "ipchat-feature-note", "Todavía no tienes una sala guardada en este dispositivo."));
    }

    conversations.appendChild(create("p", "ipchat-feature-note", "Cargando conversaciones…"));
    if (userId) {
      const { data: pairs, error: pairsError } = await db.from("ipchat_conversations")
        .select("id,user_one,user_two")
        .or("user_one.eq." + userId + ",user_two.eq." + userId)
        .limit(100);
      conversations.replaceChildren();
      if (pairsError) {
        conversations.appendChild(create("p", "ipchat-feature-error", "No se pudieron cargar los chats privados. Puedes buscar una persona abajo."));
      } else if (!pairs?.length) {
        conversations.appendChild(create("p", "ipchat-feature-note", "Todavía no tienes conversaciones privadas. Busca a alguien para comenzar."));
      } else {
        const peers = pairs.map(pair => pair.user_one === userId ? pair.user_two : pair.user_one).filter(Boolean);
        const [{ data: profiles, error: profilesError }, { data: messages, error: messagesError }, { data: hiddenConversations, error: hiddenError }] = await Promise.all([
          db.from("profiles").select("id,username,avatar_url").in("id", peers),
          db.from("ipchat_dm_messages").select("conversation_id,content,created_at,sender_id").in("conversation_id", pairs.map(pair => pair.id)).order("created_at", { ascending: false }).limit(300),
          db.from("ipchat_hidden_dm_conversations").select("conversation_id").eq("user_id", userId)
        ]);
        if (profilesError || messagesError || hiddenError) {
          conversations.appendChild(create("p", "ipchat-feature-error", "No se pudo cargar la vista previa de tus conversaciones. Puedes buscarlas por nombre."));
        } else {
          const hiddenConversationIds = new Set((hiddenConversations || []).map(item => item.conversation_id));
          const visiblePairs = pairs.filter(pair => !hiddenConversationIds.has(pair.id));
          const hiddenPairs = pairs.filter(pair => hiddenConversationIds.has(pair.id));
          const profileById = new Map((profiles || []).map(profile => [profile.id, profile]));
          const latestByConversation = new Map();
          (messages || []).forEach(message => {
            if (!latestByConversation.has(message.conversation_id)) latestByConversation.set(message.conversation_id, message);
          });
          const orderedPairs = [...visiblePairs].sort((left, right) => {
            const leftTime = Date.parse(latestByConversation.get(left.id)?.created_at || 0) || 0;
            const rightTime = Date.parse(latestByConversation.get(right.id)?.created_at || 0) || 0;
            return rightTime - leftTime;
          });
          orderedPairs.forEach(pair => {
            const peerId = pair.user_one === userId ? pair.user_two : pair.user_one;
            const profile = profileById.get(peerId);
            if (!profile) return;
            const latest = latestByConversation.get(pair.id);
            const itemRow = create("div", "ipchat-home-dm-row");
            const button = create("button", "ipchat-feature-user ipchat-home-dm");
            button.type = "button";
            const avatar = create("span", "ipchat-feature-avatar", getInitials(profile.username));
            const details = create("span", "ipchat-home-conversation-details");
            details.append(create("strong", "", profile.username || "Usuario"));
            const sender = latest
              ? (latest.sender_id === userId ? "TÚ ENVIASTE" : "TE ESCRIBIÓ " + (profile.username || "ESTA PERSONA"))
              : "SIN MENSAJES";
            details.append(create("span", "ipchat-home-sender", sender));
            const preview = latest ? latest.content : "Todavía no hay mensajes. Abre el chat para comenzar.";
            details.append(create("small", "ipchat-home-preview", preview));
            const time = create("span", "ipchat-home-time", latest ? formatTime(latest.created_at) : "");
            button.append(avatar, details, time);
            button.setAttribute("aria-label", "Chat con " + (profile.username || "Usuario") + (latest ? ". " + sender + ": " + latest.content : ""));
            button.addEventListener("click", async () => {
              await db.from("ipchat_hidden_dm_conversations").delete().eq("conversation_id", pair.id).eq("user_id", userId);
              dmPeer = profile;
              dmConversationId = pair.id;
              renderDirectConversation().then(subscribeDirectConversation);
            });
            const more = create("button", "ipchat-home-dm-more", "⋮");
            more.type = "button";
            more.setAttribute("aria-label", "Opciones de conversación");
            more.title = "Opciones";
            more.addEventListener("click", event => {
              event.stopPropagation();
              document.querySelectorAll(".ipchat-home-dm-menu").forEach(menu => menu.remove());
              const menu = create("div", "ipchat-home-dm-menu");
              const addOption = (label, handler, danger = false) => {
                const option = create("button", danger ? "danger" : "", label);
                option.type = "button";
                option.addEventListener("click", async e => {
                  e.stopPropagation();
                  menu.remove();
                  await handler();
                });
                menu.appendChild(option);
              };
              addOption("Ocultar", async () => {
                if (!(await hideDmConversationForMe(pair.id))) return;
                itemRow.remove();
                showToast("Conversación ocultada.");
              });
              document.body.appendChild(menu);
              const rect = more.getBoundingClientRect();
              const width = menu.offsetWidth || 160;
              menu.style.position = "fixed";
              menu.style.zIndex = "10090";
              menu.style.left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.right - width)) + "px";
              menu.style.top = Math.max(8, Math.min(window.innerHeight - menu.offsetHeight - 8, rect.bottom + 5)) + "px";
            });
            itemRow.append(button, more);
            conversations.appendChild(itemRow);
          });
          if (!conversations.querySelector(".ipchat-home-dm-row")) conversations.appendChild(create("p", "ipchat-feature-note", "No hay conversaciones para mostrar."));

        }
      }
    }

    let searchTimer;
    search.addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => searchProfiles(search.value.trim(), results), 250);
    });
  }

  function renderPrivateCodeSettings() {
    featureView.replaceChildren();
    const back = create("button", "ipchat-feature-back ipchat-private-code-back", "← Volver");
    back.type = "button";
    back.addEventListener("click", () => renderFeatureTab("settings"));
    const heading = create("h3", "", "Cambiar clave privada");
    const note = create("p", "ipchat-feature-note", "Escribe una nueva clave personal. No necesitas recordar la anterior; este cambio solo afecta al acceso a tus chats privados.");
    const form = create("form", "ipchat-private-lock-form");
    const nextField = makePrivatePasswordField("Nueva clave (máximo 8)");
    const confirmField = makePrivatePasswordField("Repite la nueva clave");
    const status = create("p", "ipchat-feature-note");
    const save = create("button", "ipchat-feature-send", "Guardar nueva clave");
    save.type = "submit";
    form.append(nextField.wrap, confirmField.wrap, save);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const next = nextField.input.value;
      if (!next || next.length > 8) {
        status.textContent = "La nueva clave debe tener entre 1 y 8 caracteres.";
        nextField.input.focus();
        return;
      }
      if (next !== confirmField.input.value) {
        status.textContent = "La nueva clave y su confirmación no coinciden.";
        confirmField.input.focus();
        return;
      }
      save.disabled = true;
      const { data, error } = await db.rpc("ipchat_reset_private_access_code", { p_new_code: next });
      save.disabled = false;
      if (error || data !== true) {
        status.textContent = error?.message || "No se pudo cambiar la clave.";
        return;
      }
      privateAccessUnlocked = true;
      nextField.input.value = "";
      confirmField.input.value = "";
      status.textContent = "Tu clave privada se actualizó correctamente.";
      showToast("Clave privada actualizada.");
    });
    featureView.append(back, heading, note, form, status);
  }

  async function renderAccountSecurity() {
    featureView.replaceChildren();
    const back = create("button", "ipchat-feature-back ipchat-private-code-back", "← Volver");
    back.type = "button";
    back.addEventListener("click", () => renderFeatureTab("settings"));

    const heading = create("h3", "", "Seguridad de tu cuenta");
    const accountPasswordHeading = create("p", "ipchat-settings-group-title", "CAMBIAR CONTRASEÑA DEL CORREO");
    const passwordLabel = create("label", "ipchat-feature-setting");
    passwordLabel.appendChild(create("span", "", "Cambiar contraseña"));
    const passwordInput = create("input", "ipchat-feature-input");
    passwordInput.type = "password";
    passwordInput.minLength = 8;
    passwordInput.autocomplete = "new-password";
    passwordInput.placeholder = "Nueva contraseña (mínimo 8)";
    const passwordButton = create("button", "ipchat-feature-back", "Guardar contraseña");
    passwordButton.type = "button";
    passwordButton.addEventListener("click", async () => {
      if (passwordInput.value.length < 8) return showToast("La contraseña debe tener al menos 8 caracteres.");
      passwordButton.disabled = true;
      const { error } = await db.auth.updateUser({ password: passwordInput.value });
      passwordButton.disabled = false;
      if (error) return showToast("No se pudo cambiar la contraseña: " + error.message);
      passwordInput.value = "";
      showToast("Contraseña actualizada.");
    });
    passwordLabel.append(passwordInput, passwordButton);

    const globalSignOut = create("button", "ipchat-feature-send", "Cerrar sesión en todos los dispositivos");
    globalSignOut.type = "button";
    globalSignOut.addEventListener("click", async () => {
      if (!window.confirm("Se cerrará tu sesión en todos los dispositivos. ¿Continuar?")) return;
      const userIdBeforeSignOut = currentSession?.user?.id;
      const { error } = await db.auth.signOut({ scope: "global" });
      if (error) return showToast("No se pudieron cerrar las demás sesiones.");
      if (userIdBeforeSignOut) localStorage.removeItem(savedRoomStorageKey(userIdBeforeSignOut));
      currentSession = null;
      currentProfileName = "";
      currentRoom = "";
      chatApp.classList.add("hidden");
      joinScreen.classList.remove("hidden");
      showAuthState();
      showToast("Sesiones cerradas en todos los dispositivos.");
    });

    featureView.append(back, heading, accountPasswordHeading, passwordLabel, globalSignOut);
  }

  async function searchProfiles(query, container) {
    container.replaceChildren();
    if (query.length < 2) {
      container.appendChild(create("p", "ipchat-feature-note", "Escribe al menos 2 letras."));
      return;
    }
    const { data, error } = await db.from("profiles")
      .select("id,username,avatar_url")
      .ilike("username", "%" + query.replace(/[%_]/g, "") + "%")
      .neq("id", currentSession.user.id)
      .order("username")
      .limit(12);
    if (error) {
      container.appendChild(create("p", "ipchat-feature-error", "No se pudo buscar usuarios. Revisa la migración avanzada."));
      return;
    }
    if (!data?.length) {
      container.appendChild(create("p", "ipchat-feature-note", "No encontramos usuarios con ese nombre."));
      return;
    }
    data.forEach(profile => {
      const button = create("button", "ipchat-feature-user");
      button.type = "button";
      const avatar = create("span", "ipchat-feature-avatar", getInitials(profile.username));
      const name = create("strong", "", profile.username);
      const arrow = create("span", "", "Abrir →");
      button.append(avatar, name, arrow);
      button.addEventListener("click", () => openDirectConversation(profile));
      container.appendChild(button);
    });
  }

  async function openDirectConversation(profile) {
    if (!(await ensurePrivateAccess(() => openDirectConversation(profile)))) return;
    const { data, error } = await db.rpc("ipchat_open_dm", { p_other_user: profile.id });
    if (error || !data) {
      const message = String(error?.message || "");
      showToast(message.includes("bloqueo entre las cuentas")
        ? "No se puede abrir este chat mientras exista un bloqueo entre las cuentas."
        : "No se pudo abrir el chat privado. Comprueba tu conexión e inténtalo de nuevo.");
      return;
    }
    dmPeer = profile;
    dmConversationId = data;
    await renderDirectConversation();
    subscribeDirectConversation();
  }

  async function renderDirectConversation() {
    featureView.replaceChildren();
    dmHiddenMessageIds.clear();
    const back = create("button", "ipchat-feature-back", "← Volver a usuarios");
    back.type = "button";
    back.addEventListener("click", () => {
      if (dmChannel) db.removeChannel(dmChannel);
      dmChannel = null;
      dmConversationId = null;
      dmPeer = null;
      dmReplyTarget = null;
      renderPrivateHome();
    });
    const title = create("h3", "ipchat-dm-title", "Chat privado · " + (dmPeer?.username || "Usuario"));
    const toolsBar = create("div", "ipchat-dm-tools");
    const searchToggle = create("button", "ipchat-dm-search-toggle", "⌕");
    searchToggle.type = "button"; searchToggle.title = "Buscar mensajes"; searchToggle.setAttribute("aria-label","Mostrar buscador");
    const searchBox = create("input", "ipchat-dm-search hidden");
    searchBox.type = "search"; searchBox.placeholder = "Buscar mensajes…"; searchBox.setAttribute("aria-label","Buscar mensajes privados");
    searchToggle.addEventListener("click", () => {
      searchToggle.classList.add("hidden");
      searchToggle.classList.remove("active");
      searchBox.classList.remove("hidden");
      searchBox.focus();
    });
    const filesButton = create("button", "ipchat-dm-tool-button", "📎 Archivos");
    filesButton.type = "button";
    const pinsButton = create("button", "ipchat-dm-tool-button", "📌 Fijados");
    pinsButton.type = "button";
    const pinsPanel = create("div", "ipchat-dm-pins-panel hidden");
    const moreButton = create("button", "ipchat-dm-more", "⋮");
    moreButton.type = "button";
    moreButton.title = "Más opciones";
    moreButton.setAttribute("aria-label", "Más opciones del chat privado");
    const moreMenu = create("div", "ipchat-dm-more-menu hidden");
    const addDmMenuAction = (label, handler, danger = false) => {
      const action = create("button", danger ? "danger" : "", label);
      action.type = "button";
      action.addEventListener("click", async () => {
        moreMenu.classList.add("hidden");
        await handler();
      });
      moreMenu.appendChild(action);
    };
    addDmMenuAction("🗑 Borrar historial", async () => {
      if (!window.confirm("¿Borrar todo el historial de este chat solo para ti? La otra persona conservará sus mensajes.")) return;
      await clearDmHistoryForMe(dmConversationId);
    }, true);
    addDmMenuAction("Quitar Oculto", async () => {
      const userId = currentSession?.user?.id;
      if (!userId) return;
      const { data: hiddenRows, error: hiddenError } = await db.from("ipchat_hidden_dm_conversations")
        .select("conversation_id").eq("user_id", userId);
      if (hiddenError) {
        console.error("No se pudieron cargar las conversaciones ocultas:", hiddenError);
        showToast("No se pudieron cargar las conversaciones ocultas.");
        return;
      }
      const hiddenIds = [...new Set((hiddenRows || []).map(row => row.conversation_id).filter(Boolean))];
      if (!hiddenIds.length) {
        showToast("No tienes conversaciones ocultas.");
        return;
      }
      const { data: pairs, error: pairsError } = await db.from("ipchat_conversations")
        .select("id,user_one,user_two").in("id", hiddenIds);
      if (pairsError) {
        showToast("No se pudieron identificar las conversaciones ocultas.");
        return;
      }
      const peerIds = (pairs || []).map(pair => pair.user_one === userId ? pair.user_two : pair.user_one).filter(Boolean);
      const { data: profiles, error: profilesError } = await db.from("profiles")
        .select("id,username").in("id", peerIds);
      if (profilesError) {
        showToast("No se pudieron cargar los nombres de las conversaciones.");
        return;
      }
      const profileById = new Map((profiles || []).map(profile => [profile.id, profile]));
      moreMenu.replaceChildren();
      moreMenu.classList.remove("hidden");
      const heading = create("div", "ipchat-dm-menu-heading", "Elige qué conversación volver a mostrar");
      moreMenu.appendChild(heading);
      (pairs || []).forEach(pair => {
        const peerId = pair.user_one === userId ? pair.user_two : pair.user_one;
        const profile = profileById.get(peerId);
        if (!profile) return;
        const option = create("button", "", profile.username || "Usuario");
        option.type = "button";
        option.addEventListener("click", async event => {
          event.stopPropagation();
          option.disabled = true;
          const { error } = await db.from("ipchat_hidden_dm_conversations")
            .delete().eq("conversation_id", pair.id).eq("user_id", userId);
          if (error) {
            option.disabled = false;
            console.error("No se pudo restaurar la conversación:", error);
            showToast("No se pudo volver a mostrar esta conversación.");
            return;
          }
          moreMenu.classList.add("hidden");
          showToast("Conversación con " + (profile.username || "Usuario") + " restaurada.");
          await renderPrivateHome();
        });
        moreMenu.appendChild(option);
      });
      if (moreMenu.children.length === 1) {
        moreMenu.appendChild(create("p", "ipchat-feature-note", "No se encontraron conversaciones para restaurar."));
      }
    });
    moreButton.addEventListener("click", event => {
      event.stopPropagation();
      moreMenu.classList.toggle("hidden");
    });
    document.addEventListener("click", event => {
      if (!moreMenu.contains(event.target) && event.target !== moreButton) moreMenu.classList.add("hidden");
    });
    let showingFiles = false;
    const applyDmFilters = () => {
      const term = searchBox.value.trim().toLocaleLowerCase();
      list.querySelectorAll(".ipchat-dm-row").forEach(row => {
        const message = dmMessageCache.get(row.dataset.dmId);
        const haystack = [message?.content,message?.attachment_name].join(" ").toLocaleLowerCase();
        const matchesText = !term || haystack.includes(term);
        const matchesFiles = !showingFiles || Boolean(message?.attachment_path);
        row.classList.toggle("hidden", !(matchesText && matchesFiles));
      });
    };
    searchBox.addEventListener("input", applyDmFilters);
    filesButton.addEventListener("click", () => {
      showingFiles = !showingFiles;
      filesButton.classList.toggle("active", showingFiles);
      applyDmFilters();
    });
    pinsButton.addEventListener("click", async () => {
      const open = pinsPanel.classList.contains("hidden");
      pinsPanel.classList.toggle("hidden", !open);
      pinsButton.classList.toggle("active", open);
      if (!open) return;
      pinsPanel.replaceChildren(create("p","ipchat-feature-note","Cargando mensajes fijados…"));
      const {data: pins,error: pinError}=await db.from("ipchat_dm_pinned_messages")
        .select("message_id,created_at").eq("conversation_id",dmConversationId).order("created_at",{ascending:false});
      pinsPanel.replaceChildren();
      if(pinError){pinsPanel.append(create("p","ipchat-feature-error","No se pudieron cargar los mensajes fijados."));return;}
      if(!pins?.length){pinsPanel.append(create("p","ipchat-feature-note","Todavía no hay mensajes fijados en esta conversación."));return;}
      const missingIds=pins.map(pin=>pin.message_id).filter(id=>!dmMessageCache.has(id));
      if(missingIds.length){
        const {data:olderMessages}=await db.from("ipchat_dm_messages")
          .select("id,conversation_id,sender_id,content,created_at,edited_at,attachment_path,attachment_name,attachment_type,reply_to")
          .in("id",missingIds);
        (olderMessages||[]).forEach(message=>dmMessageCache.set(message.id,message));
      }
      for(const pin of pins){
        const message=dmMessageCache.get(pin.message_id);
        const item=create("button","ipchat-dm-pin-item",message?.content || message?.attachment_name || "Mensaje fijado");
        item.type="button";
        item.addEventListener("click",()=>{
          const row=list.querySelector('[data-dm-id="'+pin.message_id+'"]');
          if(row){row.classList.remove("hidden");row.scrollIntoView({behavior:"smooth",block:"center"});}
          else if(message){renderDirectMessage(message);requestAnimationFrame(()=>list.querySelector('[data-dm-id="'+pin.message_id+'"]')?.scrollIntoView({behavior:"smooth",block:"center"}));}
          else showToast("No se pudo recuperar ese mensaje fijado.");
        });
        pinsPanel.append(item);
      }
    });
    const toolButtons = create("div","ipchat-dm-tool-buttons");
    toolButtons.append(filesButton,pinsButton);
    toolsBar.append(moreButton, searchToggle, searchBox, moreMenu);

    const list = create("div", "ipchat-dm-messages");
    list.id = "ipchatDmMessages";

    const form = create("form", "ipchat-dm-form");
    const emoji = create("button", "ipchat-dm-emoji", "☺");
    emoji.type = "button";
    emoji.title = "Elegir emoji";
    const mic = create("button", "ipchat-dm-mic", "🎙️");
    mic.type = "button";
    mic.title = "Grabar mensaje de voz";
    mic.setAttribute("aria-label", "Grabar mensaje de voz");
    let dmRecorder = null, dmStream = null, dmChunks = [], dmRecordingStartedAt = 0;
    let dmRecordingFinalizing = false;
    const attach = create("button", "ipchat-dm-attach", "＋");
    attach.type = "button";
    attach.title = "Adjuntar una foto";
    const file = create("input", "hidden");
    file.type = "file";
    file.accept = "image/jpeg,image/png,image/gif,image/webp,.pdf,.txt,.doc,.docx,application/pdf,text/plain,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    const input = create("textarea", "ipchat-dm-input");
    input.rows = 1;
    input.maxLength = 2000;
    input.placeholder = "Escribe un mensaje...";
    input.addEventListener("input", () => {
      input.style.height = "auto";
      input.style.height = Math.min(input.scrollHeight, 120) + "px";
    });
    input.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        form.requestSubmit();
      }
    });
    const preview = create("span", "ipchat-dm-file-name");
    const send = create("button", "ipchat-dm-send", "➤");
    send.type = "submit";
    send.title = "Enviar mensaje";
    mic.addEventListener("click", async () => {
      if (dmRecordingFinalizing) return;
      if (dmRecorder?.state === "recording") {
        mic.disabled = true;
        mic.textContent = "…";
        dmRecorder.stop();
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        showToast("Este navegador no admite grabación de audio.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!document.body.contains(form) || !dmConversationId || !currentSession?.user?.id) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        const mime = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"]
          .find(type => MediaRecorder.isTypeSupported(type));
        const recorder = new MediaRecorder(stream, mime
          ? { mimeType: mime, audioBitsPerSecond: 32000 }
          : { audioBitsPerSecond: 32000 });
        const chunks = [];
        const conversationAtStart = dmConversationId;
        const senderAtStart = currentSession.user.id;
        dmRecorder = recorder; dmStream = stream; dmChunks = chunks;
        dmRecordingStartedAt = Date.now();
        recorder.ondataavailable = event => { if (event.data?.size) chunks.push(event.data); };
        recorder.onstop = async () => {
          dmRecordingFinalizing = true;
          const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
          const seconds = Math.max(1, Math.min(90, Math.round((Date.now() - dmRecordingStartedAt) / 1000)));
          stream.getTracks().forEach(track => track.stop());
          if (dmStream === stream) dmStream = null;
          if (dmRecorder === recorder) dmRecorder = null;
          dmChunks = [];
          mic.textContent = "🎙️";
          mic.disabled = false;
          try {
            if (!blob.size || blob.size > 8 * 1024 * 1024) throw new Error("El audio está vacío o supera 8 MB.");
            if (dmConversationId !== conversationAtStart || currentSession?.user?.id !== senderAtStart) {
              throw new Error("La conversación cambió; vuelve a grabar el audio.");
            }
            const ext = blob.type.includes("ogg") ? "ogg" : blob.type.includes("mp4") ? "m4a" : "webm";
            const audioType = blob.type.includes("ogg") ? "audio/ogg" : blob.type.includes("mp4") ? "audio/mp4" : "audio/webm";
            const path = conversationAtStart + "/" + senderAtStart + "/" + crypto.randomUUID() + "." + ext;
            const { error: uploadError } = await db.storage.from("ipchat-dm-files").upload(path, blob, {
              cacheControl: "3600", contentType: audioType, upsert: false
            });
            if (uploadError) throw uploadError;
            const { data: inserted, error } = await db.from("ipchat_dm_messages").insert({
              conversation_id: conversationAtStart, sender_id: senderAtStart,
              content: "🎙️ Mensaje de voz", attachment_path: path, attachment_name: "Mensaje de voz (" + seconds + " s)",
              attachment_type: audioType, reply_to: dmReplyTarget?.id || null
            }).select("*").single();
            if (error || !inserted?.id) {
              await db.storage.from("ipchat-dm-files").remove([path]);
              throw error || new Error("No se confirmó el envío del audio.");
            }
            renderDirectMessage(inserted);
            dmReplyTarget = null;
            form.querySelector(".ipchat-dm-replying")?.remove();
            showToast("Mensaje de voz enviado.");
          } catch (error) {
            console.error("Error enviando audio privado:", error);
            showToast(error?.message || "No se pudo enviar el audio privado.");
          } finally {
            dmRecordingFinalizing = false;
          }
        };
        recorder.start(250);
        mic.textContent = "■";
        mic.title = "Detener y enviar audio";
        mic.setAttribute("aria-label", "Detener y enviar audio");
        showToast("Grabando… pulsa ■ para enviar.");
      } catch (error) {
        console.error("No se pudo iniciar el micrófono privado:", error);
        showToast("No se pudo acceder al micrófono. Revisa el permiso del navegador.");
      }
    });

    attach.addEventListener("click", () => file.click());
    file.addEventListener("change", () => { preview.textContent = file.files?.[0]?.name || ""; });

    emoji.addEventListener("click", event => {
      event.stopPropagation();
      const existing = form.querySelector(".ipchat-dm-emoji-picker");
      if (existing) { existing.remove(); return; }
      const panel = create("div", "ipchat-dm-emoji-picker");
      quickEmojis.forEach(symbol => {
        const choice = create("button", "", symbol);
        choice.type = "button";
        choice.addEventListener("click", () => {
          const from = input.selectionStart ?? input.value.length;
          const to = input.selectionEnd ?? from;
          input.setRangeText(symbol, from, to, "end");
          input.dispatchEvent(new Event("input", { bubbles: true }));
          panel.remove();
          input.focus();
        });
        panel.appendChild(choice);
      });
      form.appendChild(panel);
    });

    form.append(emoji, mic, attach, input, file, preview, send);
    send.addEventListener("pointerdown", event => {
      // Evita que el botón robe el foco del teclado móvil antes del submit.
      event.preventDefault();
    });
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const content = input.value.trim(), selectedFile = file.files?.[0] || null;
      if ((!content && !selectedFile) || !dmConversationId) return;
      if (selectedFile && (selectedFile.size > 8 * 1024 * 1024 || !(
        ["image/jpeg","image/png","image/gif","image/webp"].includes(selectedFile.type) ||
        ["application/pdf","text/plain","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document"].includes(selectedFile.type) ||
        /\.(pdf|txt|doc|docx)$/i.test(selectedFile.name)
      ))) {
        showToast("Adjunta una imagen, PDF, TXT, DOC o DOCX de máximo 8 MB.");
        return;
      }
      send.disabled = true;
      attach.disabled = true;
      emoji.disabled = true;
      let attachmentPath = null, attachmentName = null, attachmentType = null;
      try {
        if (selectedFile) {
          const safeName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
          const extension = selectedFile.name.split(".").pop().toLowerCase();
          const inferredType = selectedFile.type || ({
            jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp",
            pdf: "application/pdf", txt: "text/plain", doc: "application/msword",
            docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          }[extension] || "application/octet-stream");
          attachmentPath = dmConversationId + "/" + currentSession.user.id + "/" + crypto.randomUUID() + "-" + safeName;
          const { error: uploadError } = await db.storage.from("ipchat-dm-files").upload(attachmentPath, selectedFile, {
            cacheControl: "3600", contentType: inferredType, upsert: false
          });
          if (uploadError) throw uploadError;
          attachmentName = selectedFile.name;
          attachmentType = inferredType;
        }
        const { data: insertedMessage, error } = await db.from("ipchat_dm_messages").insert({
          conversation_id: dmConversationId,
          sender_id: currentSession.user.id,
          content: content || (selectedFile ? (["image/jpeg","image/png","image/gif","image/webp"].includes(attachmentType) ? " " : "📎 " + selectedFile.name) : ""),
          attachment_path: attachmentPath,
          attachment_name: attachmentName,
          attachment_type: attachmentType,
          reply_to: dmReplyTarget?.id || null
         }).select("*").single();
        if (error) throw error;
        if (!insertedMessage?.id) throw new Error("El servidor no confirmó el envío del mensaje.");
        renderDirectMessage(insertedMessage);
        refreshFeatureCounters();
        input.value = "";
        file.value = "";
        preview.textContent = "";
        dmReplyTarget = null;
        input.placeholder = "Escribe un mensaje...";
        input.style.height = "auto";
        form.querySelector(".ipchat-dm-replying")?.remove();
        form.querySelector(".ipchat-dm-emoji-picker")?.remove();
        requestAnimationFrame(() => {
          if (document.body.contains(input)) input.focus({ preventScroll: true });
        });
      } catch (error) {
        console.error("Error enviando el mensaje privado:", error);
        showToast(error?.message ? "No se pudo enviar: " + error.message : "No se pudo enviar el mensaje privado.");
      } finally {
        send.disabled = false;
        attach.disabled = false;
        emoji.disabled = false;
      }
    });
    featureView.append(back, title, toolsBar, pinsPanel, list, form);

    const { data: hiddenRows, error: hiddenError } = await db.from("ipchat_dm_hidden_messages")
      .select("message_id").eq("user_id", currentSession.user.id);
    if (hiddenError) {
      list.appendChild(create("p", "ipchat-feature-error", "No se pudo cargar tu lista de mensajes ocultos."));
      return;
    }
    (hiddenRows || []).forEach(item => dmHiddenMessageIds.add(item.message_id));

    const { data, error } = await db.from("ipchat_dm_messages")
      .select("id,conversation_id,sender_id,content,created_at,edited_at,attachment_path,attachment_name,attachment_type,reply_to")
      .eq("conversation_id", dmConversationId)
      .order("created_at", { ascending: true })
      .limit(300);
    if (error) {
      list.appendChild(create("p", "ipchat-feature-error", "No se pudieron cargar los mensajes. Comprueba la migración."));
      return;
    }
    const visibleMessages=(data || []).filter(message => !dmHiddenMessageIds.has(message.id));
    visibleMessages.forEach(message => renderDirectMessage(message,{scroll:false,reactions:false}));
    await refreshDmReactionsForMessages(visibleMessages);
    await markDmMessagesRead(visibleMessages);
    await refreshDmReadReceipts();
    await markFeatureRead("private", dmConversationId);
    list.scrollTop = list.scrollHeight;
    input.focus({preventScroll:true});
  }

  let dmReplyTarget = null;
  const dmMessageCache = new Map();
  const dmHiddenMessageIds = new Set();
  document.addEventListener("click", event => {
    if (event.target.closest(".ipchat-dm-more, .ipchat-dm-menu, .ipchat-dm-menu-floating, .ipchat-home-dm-more, .ipchat-home-dm-menu")) return;
    document.querySelectorAll(".ipchat-dm-menu-floating").forEach(menu => menu.remove());
    document.querySelectorAll(".ipchat-home-dm-menu").forEach(menu => menu.remove());
    const searchInput = document.querySelector(".ipchat-dm-search");
    const searchIcon = document.querySelector(".ipchat-dm-search-toggle");
    if (searchInput && searchIcon && !searchInput.classList.contains("hidden") &&
        !event.target.closest(".ipchat-dm-search") &&
        !event.target.closest(".ipchat-dm-search-toggle")) {
      searchInput.blur();
      searchInput.classList.add("hidden");
      searchIcon.classList.remove("hidden", "active");
      searchInput.value = "";
      searchInput.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (!event.target.closest(".ipchat-dm-emoji, .ipchat-dm-emoji-picker")) {
      document.querySelectorAll(".ipchat-dm-emoji-picker").forEach(panel => panel.remove());
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      document.querySelectorAll(".ipchat-dm-menu-floating").forEach(menu => menu.remove());
      const searchInput = document.querySelector(".ipchat-dm-search");
      const searchIcon = document.querySelector(".ipchat-dm-search-toggle");
      if (searchInput && searchIcon && !searchInput.classList.contains("hidden")) {
        searchInput.blur();
        searchInput.classList.add("hidden");
        searchIcon.classList.remove("hidden", "active");
        searchInput.value = "";
        searchInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
  });
  async function markDmMessagesRead(messages) {
    const incoming=(messages||[]).filter(item=>item.sender_id!==currentSession?.user?.id);
    if(!incoming.length||!currentSession?.user?.id)return;
    const rows=incoming.map(item=>({conversation_id:item.conversation_id,message_id:item.id,reader_id:currentSession.user.id}));
    const {error}=await db.from("ipchat_dm_message_reads").upsert(rows,{onConflict:"message_id,reader_id",ignoreDuplicates:true});
    if(error)console.warn("No se pudieron marcar mensajes privados como vistos:",error);
    await refreshDmReadReceipts();
  }
  async function refreshDmReadReceipts() {
    const own=[...dmMessageCache.values()].filter(item=>item.sender_id===currentSession?.user?.id);
    if(!own.length||!dmConversationId)return;
    const ids=own.map(item=>item.id);
    const {data,error}=await db.from("ipchat_dm_message_reads").select("message_id,reader_id").in("message_id",ids);
    if(error){console.warn("No se pudieron consultar las confirmaciones de lectura:",error);return;}
    const seen=new Set((data||[]).filter(item=>item.reader_id!==currentSession.user.id).map(item=>item.message_id));
    ids.forEach(id=>{
      const receipt=document.querySelector('[data-message-id="'+id+'"].ipchat-dm-read');
      if(receipt){receipt.textContent=seen.has(id)?"✓✓":"✓";receipt.title=seen.has(id)?"Visto por la otra persona":"Enviado";}
    });
  }

  async function editDirectMessage(message) {
    if (!message || message.sender_id !== currentSession?.user?.id) return;
    const row = document.querySelector('[data-dm-id="' + message.id + '"]');
    const bubble = row?.querySelector(".ipchat-dm-message");
    if (!bubble) return;
    const editor = create("form", "ipchat-inline-message-editor");
    const field = create("textarea", "", message.content || "");
    field.maxLength = 2000; field.rows = 3; field.setAttribute("aria-label", "Editar mensaje privado");
    const actions = create("div", "ipchat-inline-editor-actions");
    const cancel = create("button", "", "Cancelar"); cancel.type = "button";
    const save = create("button", "", "Guardar"); save.type = "submit";
    actions.append(cancel, save); editor.append(field, actions); bubble.replaceChildren(editor); field.focus();
    cancel.addEventListener("click", () => {
      const restored=create("p","ipchat-dm-text",message.content||"");
      editor.replaceWith(restored);
    });
    editor.addEventListener("submit", async event => {
      event.preventDefault();
      const content = field.value.trim();
      if (!content || content.length > 2000) { showToast("El mensaje debe tener entre 1 y 2000 caracteres."); field.focus(); return; }
      if (content === (message.content || "")) { cancel.click(); return; }
      save.disabled = true; cancel.disabled = true;
      const { data, error } = await db.from("ipchat_dm_messages")
        .update({ content, edited_at: new Date().toISOString() })
        .eq("id", message.id)
        .eq("conversation_id", dmConversationId)
        .eq("sender_id", currentSession.user.id)
        .select("id,conversation_id,sender_id,content,created_at,edited_at,attachment_path,attachment_name,attachment_type,reply_to")
        .maybeSingle();
      if (error || !data) {
        console.error("Error editando mensaje privado:", error);
        showToast(error?.message ? "No se pudo editar: " + error.message : "No se pudo confirmar la edición.");
        save.disabled = false; cancel.disabled = false; return;
      }
      document.querySelectorAll(".ipchat-dm-menu-floating").forEach(menu => menu.remove());
      dmMessageCache.set(data.id, data);
      Object.assign(message, data);
      const currentRow = document.querySelector('[data-dm-id="' + data.id + '"]');
      const currentBubble = currentRow?.querySelector(".ipchat-dm-message");
      if (currentBubble) currentBubble.replaceChildren(create("p", "ipchat-dm-text", data.content));
      const meta = currentRow?.querySelector(".ipchat-dm-meta");
      if (meta) meta.textContent = formatTime(data.created_at) + " · editado";
      if (editor.isConnected) editor.replaceWith(create("p", "ipchat-dm-text", data.content));
      showToast("Mensaje privado editado.");
    });
  }
  async function deleteDirectMessage(message, scope = "me") {
    if (!message?.id || !dmConversationId) return;
    if (scope === "all" && message.sender_id !== currentSession?.user?.id) return;
    if (scope === "me") {
      const { error } = await db.from("ipchat_dm_hidden_messages").insert({
        message_id: message.id,
        user_id: currentSession.user.id
      });
      if (error && error.code !== "23505") {
        console.error("No se pudo ocultar el mensaje privado:", error);
        showToast("No se pudo borrar el mensaje solo para ti.");
        return;
      }
      dmHiddenMessageIds.add(message.id);
      document.querySelector('[data-dm-id="' + message.id + '"]')?.remove();
      showToast("Mensaje borrado para ti.");
      return;
    }
    if (!confirm("¿Borrar este mensaje para todos los participantes?")) return;
    const { data: deleted, error } = await db.rpc("ipchat_delete_own_dm_message_for_all", {
      p_message_id: message.id
    });
    if (error || deleted !== true) {
      console.error("No se pudo borrar el mensaje para todos:", error);
      showToast(error?.message || "No se pudo borrar para todos. Comprueba que el mensaje sea tuyo.");
      return;
    }
    if (message.attachment_path) {
      const { error: storageError } = await db.storage.from("ipchat-dm-files").remove([message.attachment_path]);
      if (storageError) console.warn("No se pudo retirar el adjunto privado:", storageError);
    }
    document.querySelector('[data-dm-id="' + message.id + '"]')?.remove();
    showToast("Mensaje borrado para todos.");
  }

  const dmQuickReactions = ["😀","😂","🥰","😍"];
  const dmMoreReactions = ["❤️","👍","👎","🔥","👏","🙏","😮","😢","🎉","🤔","💯","✨","🙌","😎","🤝","💡"];
  function renderDmReactionData(messageId,area,data) {
    if(!area||!messageId)return;
    area.replaceChildren();
    const counts=new Map();
    (data||[]).forEach(item=>{
      const entry=counts.get(item.emoji)||{count:0,mine:false};
      entry.count++;if(item.user_id===currentSession?.user?.id)entry.mine=true;
      counts.set(item.emoji,entry);
    });
    counts.forEach((entry,emoji)=>{
      const chip=create("button","ipchat-dm-reaction"+(entry.mine?" mine":""),emoji+" "+entry.count);
      chip.type="button";chip.title=entry.mine?"Quitar tu reacción":"Reaccionar";
      chip.addEventListener("click",()=>toggleDmReaction(messageId,emoji,area));
      area.append(chip);
    });
    const add=create("button","ipchat-dm-reaction-add","＋");
    add.type="button";add.title="Añadir reacción";
    add.addEventListener("click",()=>{
      area.querySelector(".ipchat-dm-reaction-picker")?.remove();
      const picker=create("div","ipchat-dm-reaction-picker");
      [...dmQuickReactions,...dmMoreReactions].forEach(emoji=>{
        const choice=create("button","",emoji);choice.type="button";
        choice.addEventListener("click",()=>{picker.remove();toggleDmReaction(messageId,emoji,area);});
        picker.append(choice);
      });
      area.append(picker);
    });
    area.append(add);
  }
  async function refreshDmReactions(messageId,area) {
    if(!area||!messageId)return;
    const {data,error}=await db.from("ipchat_dm_reactions").select("emoji,user_id").eq("message_id",messageId);
    if(error){console.warn("No se pudieron cargar reacciones privadas:",error);return;}
    renderDmReactionData(messageId,area,data||[]);
  }
  async function refreshDmReactionsForMessages(messages) {
    const ids=(messages||[]).map(message=>message.id).filter(Boolean);
    if(!ids.length)return;
    const {data,error}=await db.from("ipchat_dm_reactions").select("message_id,emoji,user_id").in("message_id",ids);
    if(error){console.warn("No se pudieron cargar las reacciones privadas:",error);return;}
    const grouped=new Map();
    (data||[]).forEach(item=>{if(!grouped.has(item.message_id))grouped.set(item.message_id,[]);grouped.get(item.message_id).push(item);});
    ids.forEach(id=>{
      const area=document.querySelector('[data-dm-id="'+id+'"] .ipchat-dm-reactions');
      if(area)renderDmReactionData(id,area,grouped.get(id)||[]);
    });
  }
  async function toggleDmReaction(messageId,emoji,area) {
    const userId=currentSession?.user?.id;if(!userId)return;
    const {data:existing,error:readError}=await db.from("ipchat_dm_reactions").select("id")
      .eq("message_id",messageId).eq("user_id",userId).eq("emoji",emoji).maybeSingle();
    if(readError){showToast("No se pudo consultar la reacción.");return;}
    const result=existing
      ? await db.from("ipchat_dm_reactions").delete().eq("id",existing.id)
      : await db.from("ipchat_dm_reactions").insert({message_id:messageId,user_id:userId,emoji});
    if(result.error){showToast("No se pudo guardar la reacción.");return;}
    await refreshDmReactions(messageId,area);
  }
  async function toggleDmPin(message) {
    const {data:existing,error:readError}=await db.from("ipchat_dm_pinned_messages").select("id")
      .eq("conversation_id",dmConversationId).eq("message_id",message.id).maybeSingle();
    if(readError){showToast("No se pudo consultar el mensaje fijado.");return;}
    const result=existing
      ? await db.from("ipchat_dm_pinned_messages").delete().eq("id",existing.id)
      : await db.from("ipchat_dm_pinned_messages").insert({conversation_id:dmConversationId,message_id:message.id,pinned_by:currentSession.user.id});
    if(result.error){showToast("No se pudo actualizar el mensaje fijado.");return;}
    showToast(existing?"Mensaje quitado de fijados.":"Mensaje fijado en esta conversación.");
    const panel=document.querySelector(".ipchat-dm-pins-panel");
    if(panel&&!panel.classList.contains("hidden")) {
      panel.classList.add("hidden");
      const pinButton=document.querySelector(".ipchat-dm-tool-buttons .ipchat-dm-tool-button:last-child");
      pinButton?.classList.remove("active");
      pinButton?.click();
    }
  }

  async function renderDirectMessage(message, options = {}) {
    const list = document.getElementById("ipchatDmMessages");
    if (!list || !message?.id || dmHiddenMessageIds.has(message.id) || list.querySelector('[data-dm-id="' + message.id + '"]')) return;
    const mine = message.sender_id === currentSession.user.id;
    const row = create("article", "ipchat-dm-row" + (mine ? " own" : ""));
    row.dataset.dmId = message.id;
    const bubble = create("div", "ipchat-dm-message" + (mine ? " own" : ""));
    dmMessageCache.set(message.id, message);

    if (message.reply_to) {
      const original = dmMessageCache.get(message.reply_to);
      const quoteText = original
        ? "↩ " + (original.sender_id === currentSession.user.id ? "Tú" : (dmPeer?.username || "Usuario")) + ": " + (original.content || "Foto").slice(0, 90)
        : "↩ Mensaje respondido";
      bubble.appendChild(create("div", "ipchat-dm-reply-quote", quoteText));
    }
    if (message.content?.trim()) bubble.appendChild(create("p", "ipchat-dm-text", message.content));
    if (message.attachment_path) {
      if ((message.attachment_type || "").startsWith("audio/")) {
        const audio = create("audio", "ipchat-dm-audio");
        audio.controls = true;
        audio.preload = "metadata";
        audio.setAttribute("aria-label", message.attachment_name || "Mensaje de voz");
        bubble.appendChild(audio);
        db.storage.from("ipchat-dm-files").createSignedUrl(message.attachment_path, 300).then(({data,error}) => {
          if (!error && data?.signedUrl && document.body.contains(audio)) audio.src = data.signedUrl;
        });
      } else if ((message.attachment_type || "").startsWith("image/")) {
        const image = create("img", "ipchat-dm-image");
        image.alt = message.attachment_name || "Foto enviada";
        image.loading = "lazy";
        bubble.appendChild(image);
        db.storage.from("ipchat-dm-files").createSignedUrl(message.attachment_path, 300).then(({data,error}) => {
          if (!error && data?.signedUrl && document.body.contains(image)) {
            image.src = data.signedUrl;
            image.tabIndex=0;
            image.setAttribute("role","button");
            image.title="Abrir imagen";
            image.addEventListener("click",()=>window.open(data.signedUrl,"_blank","noopener,noreferrer"));
            image.addEventListener("keydown",event=>{
              if(event.key==="Enter"||event.key===" "){event.preventDefault();window.open(data.signedUrl,"_blank","noopener,noreferrer");}
            });
            const save = create("a","ipchat-dm-save-image","Guardar imagen");
            save.href = data.signedUrl; save.download = message.attachment_name || "imagen";
            save.rel = "noopener";
            save.addEventListener("click",async event=>{
              event.preventDefault();event.stopPropagation();
              try{
                const response=await fetch(data.signedUrl);
                if(!response.ok) throw new Error("No se pudo descargar la imagen.");
                const objectUrl=URL.createObjectURL(await response.blob());
                const link=document.createElement("a");link.href=objectUrl;link.download=message.attachment_name||"imagen";
                document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);
              }catch(error){console.warn("No se pudo guardar la imagen privada:",error);showToast("No se pudo guardar la imagen.");}
            });
            bubble.insertBefore(save,image.nextSibling);
          } else if(error) console.warn("No se pudo abrir la imagen privada:",error);
        });
      } else {
        const fileLink=create("a","ipchat-dm-file-link","📄 "+(message.attachment_name||"Descargar archivo"));
        fileLink.target="_blank"; fileLink.rel="noopener noreferrer";
        bubble.appendChild(fileLink);
        db.storage.from("ipchat-dm-files").createSignedUrl(message.attachment_path,300).then(({data,error})=>{
          if(!error&&data?.signedUrl&&document.body.contains(fileLink)){fileLink.href=data.signedUrl;fileLink.download=message.attachment_name||"archivo";}
          else if(error) console.warn("No se pudo autorizar el archivo privado:",error);
        });
      }
    }
    const reactionArea=create("div","ipchat-dm-reactions");
    bubble.appendChild(reactionArea);
    if(options.reactions!==false) refreshDmReactions(message.id,reactionArea);
    const footer = create("div", "ipchat-dm-footer");
    const meta = create("small", "ipchat-dm-meta", formatTime(message.created_at) + (message.edited_at ? " · editado" : ""));
    if (mine) footer.appendChild(meta);
    if (mine) {
      const receipt = create("small", "ipchat-dm-read", "✓");
      receipt.title = "Enviado";
      receipt.dataset.messageId = message.id;
      footer.appendChild(receipt);
    }
    const actions = create("div", "ipchat-dm-actions");
    const more = create("button", "ipchat-dm-more", "⋮");
    more.type = "button";
    more.setAttribute("aria-label", "Más opciones del mensaje");
    more.title = "Más opciones";
    more.addEventListener("click", event => {
      event.stopPropagation();
      document.querySelectorAll(".ipchat-dm-menu-floating").forEach(menu => menu.remove());
      const menu = create("div", "ipchat-dm-menu ipchat-dm-menu-floating");
      const addAction = (label, handler) => {
        const option = create("button", "", label);
        option.type = "button";
        option.addEventListener("click", event => {
          event.stopPropagation();
          menu.remove();
          handler();
        });
        menu.appendChild(option);
      };
      addAction("↩ Responder", () => {
        dmReplyTarget = message;
        const composer = document.querySelector(".ipchat-dm-form");
        const composerInput = composer?.querySelector("textarea");
        if (composerInput) {
          composer.querySelector(".ipchat-dm-replying")?.remove();
          const reply = create("div", "ipchat-dm-replying");
          const replyLabel = create("span", "", "Respondiendo: " + (message.content || "foto").slice(0, 55));
          const replyClose = create("button", "ipchat-dm-reply-cancel", "×");
          replyClose.type = "button"; replyClose.title = "Quitar respuesta"; replyClose.setAttribute("aria-label", "Quitar respuesta");
          replyClose.addEventListener("click", () => { dmReplyTarget = null; reply.remove(); });
          reply.append(replyLabel, replyClose); composer.prepend(reply); composerInput.focus();
        }
      });
      if (mine && message.content?.trim() && !message.attachment_path) {
        addAction("✎ Editar", () => editDirectMessage(message));
      }
      addAction("⌫ Borrar para mí", () => deleteDirectMessage(message, "me"));
      if (mine) addAction("⌫ Borrar para todos", () => deleteDirectMessage(message, "all"));
      document.body.appendChild(menu);
      const rect = more.getBoundingClientRect();
      const rowRect = row.getBoundingClientRect();
      const menuHeight = menu.offsetHeight;
      const menuWidth = menu.offsetWidth;
      if (!mine) {
        const leftSide = rowRect.left - menuWidth - 8;
        const rightSide = rowRect.right + 8;
        const left = leftSide >= 8 ? leftSide : Math.min(window.innerWidth - menuWidth - 8, rightSide);
        menu.style.left = Math.max(8, left) + "px";
        menu.style.top = Math.max(8, Math.min(window.innerHeight - menuHeight - 8, rect.top - 8)) + "px";
      } else {
        menu.style.right = Math.max(8, window.innerWidth - rect.right) + "px";
        menu.style.top = Math.max(8, rect.top - menuHeight - 8) + "px";
      }
    });
    actions.appendChild(more);
    if (mine) footer.appendChild(actions);
    else footer.append(actions, meta);
    row.append(bubble, footer);
    list.appendChild(row);
    if(options.scroll!==false) list.scrollTop = list.scrollHeight;
  }

  async function openDirectConversationById(conversationId) {
    if (!currentSession?.user || !conversationId) return;
    const { data: conversation, error: conversationError } = await db
      .from("ipchat_conversations")
      .select("user_one,user_two")
      .eq("id", conversationId)
      .maybeSingle();
    if (conversationError || !conversation) {
      showToast("No se pudo abrir esa conversación privada.");
      return;
    }
    const peerId = conversation.user_one === currentSession.user.id
      ? conversation.user_two
      : conversation.user_one;
    if (!peerId || (conversation.user_one !== currentSession.user.id && conversation.user_two !== currentSession.user.id)) {
      showToast("Esta conversación no pertenece a tu cuenta.");
      return;
    }
    const { data: profile, error: profileError } = await db
      .from("profiles")
      .select("id,username,avatar_url")
      .eq("id", peerId)
      .maybeSingle();
    if (profileError || !profile) {
      showToast("No se pudo cargar el perfil de este contacto.");
      return;
    }
    dmPeer = profile;
    dmConversationId = conversationId;
    openFeatureModal("private");
    if (!privateAccessUnlocked) return;
    await renderDirectConversation();
    subscribeDirectConversation();
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete("dm");
    window.history.replaceState({}, "", cleanUrl);
  }

  window.ipchatOpenDirectConversationById = openDirectConversationById;

  // Mantiene actualizadas las dos marcas aunque el navegador no entregue un evento Realtime.
  if (!window.ipchatDmReceiptPoll) {
    window.ipchatDmReceiptPoll = window.setInterval(() => {
      if (dmConversationId && !document.hidden) refreshDmReadReceipts();
    }, 5000);
  }

  function subscribeDirectConversation() {
    if (dmChannel) db.removeChannel(dmChannel);
    const conversationId = dmConversationId;
    dmChannel = db.channel("ipchat-dm-" + conversationId)
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "ipchat_dm_messages",
        filter: "conversation_id=eq." + conversationId
      }, payload => {
        renderDirectMessage(payload.new);
        if(payload.new.sender_id!==currentSession?.user?.id) markDmMessagesRead([payload.new]);
        refreshFeatureCounters();
      })
      .on("postgres_changes", {
        event: "UPDATE", schema: "public", table: "ipchat_dm_messages",
        filter: "conversation_id=eq." + conversationId
      }, payload => {
        const old = document.querySelector('[data-dm-id="' + payload.new.id + '"]');
        old?.remove();
        renderDirectMessage(payload.new);
      })
      .on("postgres_changes", {
        event: "DELETE", schema: "public", table: "ipchat_dm_messages"
      }, payload => document.querySelector('[data-dm-id="' + payload.old?.id + '"]')?.remove())
      .on("postgres_changes", {event:"INSERT",schema:"public",table:"ipchat_dm_message_reads",filter:"conversation_id=eq."+conversationId}, () => refreshDmReadReceipts())
      .on("postgres_changes", {event:"*",schema:"public",table:"ipchat_dm_reactions"}, payload => {
        const messageId=payload.new?.message_id||payload.old?.message_id;
        const message=dmMessageCache.get(messageId);
        if(message?.conversation_id===conversationId){
          const area=document.querySelector('[data-dm-id="'+messageId+'"] .ipchat-dm-reactions');
          if(area) refreshDmReactions(messageId,area);
        }
      })
      .subscribe();
  }


  let voiceRecorder = null;
  let voiceStream = null;
  let voiceChunks = [];
  let voiceStartedAt = 0;
  let voiceStopTimer = null;
  let voiceChannel = null;
  let voiceFinalizing = false;

  let roomAdminRenderToken = 0;

  async function renderRoomAdmins() {
    // Evita duplicados al actualizar después de nombrar, retirar o expulsar.
    const backButton = featureView.querySelector(":scope > .ipchat-feature-back");
    featureView.replaceChildren();
    if (backButton) featureView.appendChild(backButton);

    const renderToken = ++roomAdminRenderToken;
    const heading = create("h3", "", "Administradores de sala");
    let roomOwnerId = null;
    let roomSuccessorId = null;
    const adminContact = create("button", "ipchat-room-contact-link", "Hablar con administrador");
    adminContact.type = "button";
    const contactSeparator = create("span", "ipchat-room-contact-separator", "|");
    const ownerContact = create("button", "ipchat-room-contact-link", "Hablar con propietario");
    ownerContact.type = "button";
    const contactRow = create("div", "ipchat-room-contact-row");
    contactRow.append(adminContact, contactSeparator, ownerContact);
    const intro = create("p", "ipchat-feature-note",
      "El propietario conserva el control aunque salga de la sala. Puede cambiar al sucesor cuando quiera. Solo el propietario puede levantar una suspensión.");
    const loadingNote = create("p", "ipchat-feature-note", "Cargando ajustes de administración…");
    featureView.append(heading, intro, loadingNote);
    featureView.dataset.adminCanModerate = "false";

    const openRoomContact = async (targetId, roleLabel, button) => {
      if (!targetId) {
        showToast("Todavía no hay un " + roleLabel.toLowerCase() + " designado en esta sala.");
        return;
      }
      if (targetId === currentSession?.user?.id) {
        showToast("Ese cargo te pertenece a ti.");
        return;
      }
      button.disabled = true;
      const { data: profile, error: profileError } = await db.from("profiles")
        .select("id,username,avatar_url").eq("id", targetId).maybeSingle();
      button.disabled = false;
      if (profileError || !profile) {
        showToast("No se pudo cargar el perfil del " + roleLabel.toLowerCase() + ".");
        return;
      }
      await openDirectConversation(profile);
    };
    adminContact.addEventListener("click", () =>
      openRoomContact(roomSuccessorId, "administrador", adminContact));
    ownerContact.addEventListener("click", () =>
      openRoomContact(roomOwnerId, "propietario", ownerContact));

    if (!currentRoom) {
      loadingNote.remove();
      featureView.appendChild(create("p", "ipchat-feature-note", "Entra a una sala para administrar sus integrantes."));
      return;
    }

    const roomCodeAtStart = currentRoom;
    // Primero se consulta únicamente la sala para verificar permisos y mostrar
    // los ajustes autorizados sin esperar la lista completa de integrantes.
    const { data: room, error: roomError } = await db.from("rooms")
      .select("owner_user_id,successor_user_id,max_participants")
      .eq("room_code", roomCodeAtStart)
      .maybeSingle();
    if (renderToken !== roomAdminRenderToken || currentRoom !== roomCodeAtStart) return;
    loadingNote.remove();

    if (roomError || !room) {
      featureView.appendChild(create("p", "ipchat-feature-error", "No se pudo consultar el propietario de la sala."));
      return;
    }

    const me = currentSession.user.id;
    const isOwner = room.owner_user_id === me;
    const isSuccessor = room.successor_user_id === me;
    roomOwnerId = room.owner_user_id;
    roomSuccessorId = room.successor_user_id;
    adminContact.disabled = !roomSuccessorId || roomSuccessorId === me;
    ownerContact.disabled = !roomOwnerId || roomOwnerId === me;
    if (!roomSuccessorId) adminContact.title = "La sala todavía no tiene administrador designado";
    if (roomSuccessorId === me) adminContact.title = "Eres el administrador de esta sala";
    if (roomOwnerId === me) ownerContact.title = "Eres el propietario de esta sala";
    const canModerate = isOwner || isSuccessor;
    featureView.dataset.adminCanModerate = canModerate ? "true" : "false";

    featureView.appendChild(create("p", "ipchat-feature-note",
      isOwner ? "Tienes el control de propietario. Tu cargo se conserva aunque salgas de esta sala." :
      isSuccessor ? "Eres el sucesor. Puedes moderar integrantes normales, pero no cambiar al propietario ni al sucesor." :
      "Puedes consultar los integrantes; no tienes permisos para administrarlos."
    ));
    featureView.appendChild(create("p", "ipchat-feature-note",
      "¿Necesitas ayuda? Selecciona con quién deseas comunicarte. Se abrirá un chat privado con la persona que elijas."
    ));
    featureView.appendChild(contactRow);

    let successorNote = null;
    if (isOwner) {
      const successorPanel = create("section", "ipchat-admin-panel");
      successorPanel.appendChild(create("strong", "", "CONTROL DEL SUCESOR"));
      // No usar "members" aquí: la lista se carga de forma asíncrona más abajo.
      // Primero se muestra un estado seguro y luego se actualiza con el nombre real.
      successorNote = create("p", "ipchat-feature-note",
        room.successor_user_id
          ? "Cargando sucesor actual…"
          : "Todavía no has nombrado un sucesor."
      );
      successorPanel.appendChild(successorNote);

      const ownerActions = create("div", "ipchat-room-owner-actions");
      if (room.successor_user_id) {
        const clearSuccessor = create("button", "ipchat-admin-action ipchat-admin-action-secondary", "Quitar sucesor actual");
        clearSuccessor.type = "button";
        clearSuccessor.addEventListener("click", async () => {
          if (!window.confirm("¿Quieres retirar el cargo del sucesor actual?")) return;
          clearSuccessor.disabled = true;
          const { error: successorError } = await db.rpc("ipchat_set_room_successor", {
            p_room_code: roomCodeAtStart,
            p_successor_user: null
          });
          if (successorError) {
            clearSuccessor.disabled = false;
            return showToast(successorError.message || "No se pudo retirar al sucesor.");
          }
          showToast("Sucesor retirado. Puedes nombrar a otra persona.");
          await renderRoomAdmins();
        });
        ownerActions.appendChild(clearSuccessor);
      }

      const dissolveRoom = create("button", "ipchat-admin-action ipchat-admin-action-danger", "Disolver chat");
      dissolveRoom.type = "button";
      dissolveRoom.addEventListener("click", async () => {
        const confirmation = window.prompt(`Esta acción eliminará definitivamente la sala, sus mensajes y sus integrantes. Nadie podrá volver a entrar.\n\nEscribe DISOLVER para confirmar:`);
        if (confirmation === null) return;
        if (confirmation.trim().toUpperCase() !== "DISOLVER") {
          showToast("Confirmación incorrecta. La sala sigue intacta.");
          return;
        }
        dissolveRoom.disabled = true;
        dissolveRoom.textContent = "Disolviendo…";
        const { error: dissolveError } = await db.rpc("ipchat_dissolve_room", {
          p_room_code: roomCodeAtStart
        });
        if (dissolveError) {
          dissolveRoom.disabled = false;
          dissolveRoom.textContent = "Disolver chat";
          showToast(dissolveError.message?.includes("OWNER_ONLY")
            ? "Solo el propietario puede disolver esta sala."
            : dissolveError.message || "No se pudo disolver la sala.");
          return;
        }
        try {
          await chatChannel?.send({
            type: "broadcast",
            event: "room-dissolved",
            payload: { room_code: roomCodeAtStart }
          });
        } catch (broadcastError) {
          console.warn("La sala se eliminó, pero no se pudo avisar por Realtime:", broadcastError);
        }
        closeFeatureModal();
        await leaveRoom("La sala fue disuelta. Ya puedes crear otra o unirte a una diferente.");
        document.getElementById("chatApp")?.classList.add("hidden");
        document.getElementById("joinScreen")?.classList.remove("hidden");
        featureModal?.classList.add("hidden");
        await loadRoomHistory(true);
      });
      ownerActions.appendChild(dissolveRoom);
      successorPanel.appendChild(ownerActions);
      featureView.appendChild(successorPanel);

      const invitePanel = create("section", "ipchat-admin-panel ipchat-room-invite-panel");
      invitePanel.appendChild(create("strong", "", "INVITAR A LA SALA"));
      invitePanel.appendChild(create("p", "ipchat-feature-note",
        "Solo tú, como propietario, puedes autorizar nuevos integrantes. Escribe el nombre de usuario exacto de la cuenta que quieres invitar."));
      const inviteForm = create("form", "ipchat-room-owner-actions ipchat-room-invite-form");
      const inviteInput = create("input", "ipchat-feature-input");
      inviteInput.type = "text";
      inviteInput.name = "inviteUsername";
      inviteInput.placeholder = "Nombre de usuario exacto";
      inviteInput.autocomplete = "off";
      inviteInput.maxLength = 24;
      inviteInput.minLength = 2;
      inviteInput.required = true;
      const inviteSubmit = create("button", "ipchat-admin-action", "Enviar invitación");
      inviteSubmit.type = "submit";
      const inviteStatus = create("p", "ipchat-feature-note");
      inviteStatus.setAttribute("aria-live", "polite");
      inviteForm.append(inviteInput, inviteSubmit);
      inviteForm.addEventListener("submit", async event => {
        event.preventDefault();
        const targetName = inviteInput.value.trim().replace(/\\s+/g, " ");
        if (targetName.length < 2 || targetName.length > 24) {
          inviteStatus.textContent = "Escribe un nombre de usuario válido.";
          return;
        }
        inviteSubmit.disabled = true;
        inviteSubmit.textContent = "Enviando…";
        inviteStatus.textContent = "";
        const { error: inviteError } = await db.rpc("ipchat_invite_room_member", {
          p_room_code: roomCodeAtStart,
          p_username: targetName
        });
        inviteSubmit.disabled = false;
        inviteSubmit.textContent = "Enviar invitación";
        if (inviteError) {
          const message = inviteError.message || "";
          inviteStatus.textContent = message.includes("USER_NOT_FOUND")
            ? "No encontramos ese nombre de usuario. Comprueba que esté escrito exactamente."
            : message.includes("ALREADY_MEMBER")
              ? "Esa persona ya pertenece a esta sala."
              : message.includes("USER_BANNED")
                ? "Esa cuenta tiene una suspensión activa en esta sala."
                : message.includes("CANNOT_INVITE_SELF")
                  ? "No puedes enviarte una invitación a tu propia cuenta."
                  : "No se pudo enviar la invitación. Inténtalo de nuevo.";
          inviteStatus.classList.add("ipchat-feature-error");
          return;
        }
        inviteInput.value = "";
        inviteStatus.classList.remove("ipchat-feature-error");
        inviteStatus.textContent = "Invitación creada y vinculada a esa cuenta. Comparte el código de esta sala directamente con esa persona; nadie más podrá entrar con ese código.";
      });
      invitePanel.append(inviteForm, inviteStatus);
      featureView.appendChild(invitePanel);

      const capacityPanel = create("section", "ipchat-admin-panel ipchat-capacity-panel");
      capacityPanel.appendChild(create("strong", "", "CUPO DE PARTICIPANTES"));
      capacityPanel.appendChild(create("p", "ipchat-feature-note",
        "El propietario puede cambiar el máximo de personas que pueden estar en esta sala. El administrador también cuenta dentro del cupo."));
      const capacityInput = create("input", "ipchat-feature-input");
      capacityInput.type = "number";
      capacityInput.min = "2";
      capacityInput.max = "100";
      capacityInput.step = "1";
      capacityInput.value = String(room.max_participants || 10);
      capacityInput.setAttribute("aria-label", "Máximo de participantes");
      const capacitySave = create("button", "ipchat-admin-action", "Guardar cupo");
      capacitySave.type = "button";
      capacitySave.addEventListener("click", async () => {
        const nextCapacity = Number(capacityInput.value);
        if (!Number.isInteger(nextCapacity) || nextCapacity < 2 || nextCapacity > 100) {
          showToast("El cupo debe estar entre 2 y 100 participantes.");
          return;
        }
        capacitySave.disabled = true;
        const { error: capacityError } = await db.rpc("ipchat_set_room_capacity", {
          p_room_code: roomCodeAtStart,
          p_max_participants: nextCapacity
        });
        capacitySave.disabled = false;
        if (capacityError) {
          const message = capacityError.message || "";
          showToast(message.includes("CAPACITY_BELOW_CURRENT_MEMBERS")
            ? "El cupo no puede ser menor que los integrantes actuales."
            : message.includes("OWNER_ONLY")
              ? "Solo el propietario puede cambiar el cupo."
              : "No se pudo guardar el cupo. Comprueba la migración de Supabase.");
          return;
        }
        showToast("Cupo actualizado correctamente.");
        await renderRoomAdmins();
      });
      capacityPanel.append(capacityInput, capacitySave);
      featureView.appendChild(capacityPanel);
    } else if (isSuccessor) {
      const capacityPanel = create("section", "ipchat-admin-panel ipchat-capacity-panel");
      capacityPanel.append(create("strong", "", "CUPO DE PARTICIPANTES"),
        create("p", "ipchat-feature-note", `Máximo actual: ${room.max_participants || 10} participantes. Solo el propietario puede modificar el cupo.`));
      featureView.appendChild(capacityPanel);
    }

    // Reportes y cupo no necesitan cargar integrantes ni expulsiones.
    // Se evita repetir RPC pesadas al cambiar entre pestañas.
    if (activeAdminSection !== "admins") return;

    const membersHeading = create("h4", "ipchat-settings-group-title", "INTEGRANTES DE LA SALA");
    const membersLoading = create("p", "ipchat-feature-note", "Cargando integrantes…");
    featureView.append(membersHeading, membersLoading);

    // La lista, el nombre del sucesor y el historial se completan en segundo
    // plano. La vista principal ya puede mostrarse después de verificar permisos.
    (async () => {
      try {
        // Consultar integrantes e historial al mismo tiempo para reducir la espera.
        const bansPromise = canModerate
          ? db.rpc("ipchat_room_ban_list", { p_room_code: roomCodeAtStart })
          : Promise.resolve({ data: [], error: null });
        const { data: members, error: membersError } = await db.rpc(
          "ipchat_room_admin_members",
          { p_room_code: roomCodeAtStart }
        );
        if (renderToken !== roomAdminRenderToken || currentRoom !== roomCodeAtStart ||
            activeFeatureTab !== "admins") return;
        if (membersError) {
          membersLoading.textContent = "No se pudo cargar la lista de integrantes. Vuelve a intentarlo.";
          membersLoading.classList.add("ipchat-feature-error");
          return;
        }

        if (isOwner && room.successor_user_id && successorNote) {
          const currentSuccessor = (members || []).find(member => member.member_id === room.successor_user_id);
          successorNote.textContent = currentSuccessor
            ? "Sucesor actual: " + currentSuccessor.member_name
            : "El sucesor actual ya no está en la sala. Puedes retirarlo y nombrar a otra persona.";
        }
        membersLoading.remove();
        membersHeading.classList.toggle("hidden", activeAdminSection === "capacity");

                    (members || []).forEach(member => {
              const item = create("article", "ipchat-admin-card");
              item.classList.toggle("hidden", activeAdminSection === "capacity");
              const top = create("div", "ipchat-admin-member");
              const identity = create("div", "ipchat-admin-identity");
              const roleLabel = member.member_role === "owner" ? "Propietario" :
                member.member_role === "successor" ? "Sucesor" :
                member.member_role === "admin" ? "Administrador" : "Integrante";
              identity.append(
                create("strong", "", member.member_name + (member.member_id === me ? " (tú)" : "")),
                create("span", "ipchat-admin-role", roleLabel)
              );
              top.appendChild(identity);
              const canRemove = member.member_id !== me &&
                member.member_id !== room.owner_user_id &&
                (isOwner || (isSuccessor && member.member_role === "member"));
              const canChangeSuccessor = isOwner &&
                member.member_id !== me &&
                member.member_id !== room.owner_user_id;

              if (canRemove || canChangeSuccessor) {
                const menuWrap = create("div", "ipchat-history-menu-wrap");
                const menuButton = create("button", "ipchat-history-menu-button", "⋮");
                menuButton.type = "button";
                menuButton.setAttribute("aria-label", "Opciones de " + member.member_name);
                const memberMenu = create("div", "ipchat-history-menu ipchat-admin-member-menu hidden");
                menuButton.addEventListener("click", event => {
                  event.stopPropagation();
                  document.querySelectorAll(".ipchat-admin-member-menu").forEach(open => {
                    if (open !== memberMenu) open.classList.add("hidden");
                  });
                  memberMenu.classList.toggle("hidden");
                });
                menuWrap.append(menuButton, memberMenu);
                top.appendChild(menuWrap);

                if (canChangeSuccessor) {
                  const isCurrentSuccessor = member.member_id === room.successor_user_id;
                  const successorButton = create("button", "", isCurrentSuccessor ? "Quitar sucesor" : "Nombrar / cambiar sucesor");
                  successorButton.type = "button";
                  successorButton.addEventListener("click", async () => {
                    const message = isCurrentSuccessor
                      ? "¿Retirar el cargo de sucesor a " + member.member_name + "?"
                      : "¿Nombrar a " + member.member_name + " como nuevo sucesor? Si ya existe otro, será reemplazado.";
                    if (!window.confirm(message)) return;
                    successorButton.disabled = true;
                    const { error: successorError } = await db.rpc("ipchat_set_room_successor", {
                      p_room_code: roomCodeAtStart,
                      p_successor_user: isCurrentSuccessor ? null : member.member_id
                    });
                    if (successorError) {
                      successorButton.disabled = false;
                      return showToast(successorError.message || "No se pudo cambiar el sucesor.");
                    }
                    showToast(isCurrentSuccessor ? "Sucesor retirado." : "Sucesor actualizado.");
                    await renderRoomAdmins();
                  });
                  memberMenu.appendChild(successorButton);
                }

                if (canRemove) {
                  const remove = create("button", "danger", "Expulsar de la sala");
                  remove.type = "button";
                  remove.addEventListener("click", async () => {
                    const reason = window.prompt("Escribe el motivo de la expulsión de " + member.member_name + ":");
                    if (reason === null) return;
                    const cleanReason = reason.trim();
                    if (cleanReason.length < 5) {
                      showToast("Escribe un motivo de al menos 5 caracteres.");
                      return;
                    }
                    if (!window.confirm("¿Expulsar a " + member.member_name + " de esta sala? No podrá volver a entrar hasta que el propietario quite la suspensión.\\n\\nMotivo: " + cleanReason)) return;
                    remove.disabled = true;
                    const { error: removeError } = await db.rpc("ipchat_kick_room_member", {
                      p_room_code: roomCodeAtStart,
                      p_target_user: member.member_id,
                      p_reason: cleanReason
                    });
                    if (removeError) {
                      remove.disabled = false;
                      return showToast(removeError.message || "No se pudo expulsar a esta persona.");
                    }
                    showToast("Integrante suspendido de esta sala.");
                    await renderRoomAdmins();
                  });
                  memberMenu.appendChild(remove);
                }
              }

              item.appendChild(top);
              featureView.appendChild(item);
            });

        if (canModerate) {
          const bansHeading = create("h4", "ipchat-settings-group-title", "HISTORIAL DE EXPULSIONES");
          bansHeading.classList.toggle("hidden", activeAdminSection === "capacity");
          featureView.appendChild(bansHeading);
          const bansLoading = create("p", "ipchat-feature-note", "Cargando historial de expulsiones…");
          bansLoading.classList.toggle("hidden", activeAdminSection === "capacity");
          featureView.appendChild(bansLoading);
          const { data: bans, error: bansError } = await bansPromise;
          if (renderToken !== roomAdminRenderToken || currentRoom !== roomCodeAtStart ||
              activeFeatureTab !== "admins") return;
          bansLoading.remove();
          if (bansError) {
            const note = create("p", "ipchat-feature-error", "No se pudo cargar el historial de expulsiones.");
            note.classList.toggle("hidden", activeAdminSection === "capacity");
            featureView.appendChild(note);
          } else if (!bans?.length) {
            const note = create("p", "ipchat-feature-note", "Todavía no hay integrantes suspendidos.");
            note.classList.toggle("hidden", activeAdminSection === "capacity");
            featureView.appendChild(note);
          } else {
            bans.forEach(ban => {
              const row = create("article", "ipchat-admin-card ipchat-admin-ban");
              row.classList.toggle("hidden", activeAdminSection === "capacity");
              row.append(
                create("strong", "", ban.banned_name || "Cuenta no disponible"),
                create("p", "ipchat-feature-note", "Motivo: " + ban.reason),
                create("small", "ipchat-feature-note", "Expulsó: " + (ban.expelled_by_name || "Administrador") +
                  (ban.created_at ? " · " + new Date(ban.created_at).toLocaleString("es-CO") : ""))
              );

              if (isOwner) {
                const restore = create("button", "ipchat-admin-action ipchat-admin-action-restore", "Quitar suspensión");
                restore.type = "button";
                restore.addEventListener("click", async () => {
                  if (!window.confirm("¿Quitar la suspensión de " + (ban.banned_name || "esta cuenta") + "? Podrá volver a entrar a esta sala con el código.")) return;
                  restore.disabled = true;
                  const { error: restoreError } = await db.rpc("ipchat_unban_room_member", {
                    p_room_code: roomCodeAtStart,
                    p_target_user: ban.banned_user_id
                  });
                  if (restoreError) {
                    restore.disabled = false;
                    return showToast(restoreError.message || "No se pudo quitar la suspensión.");
                  }
                  showToast("Suspensión retirada. Ya puede volver a entrar.");
                  await renderRoomAdmins();
                });
                row.appendChild(restore);
              }
              featureView.appendChild(row);
            });
          }
        }
      } catch (backgroundError) {
        console.warn("No se pudieron cargar los datos secundarios de administración:", backgroundError);
        if (renderToken === roomAdminRenderToken && currentRoom === roomCodeAtStart) {
          const errorNote = create("p", "ipchat-feature-error",
            "No se pudieron cargar los datos de integrantes o expulsiones. Vuelve a abrir Administradores.");
          featureView.appendChild(errorNote);
        }
      }
    })();
  }

  // Bandeja de reportes: solo el propietario o sucesor puede leerlos (RLS en Supabase).
  const originalRenderRoomAdmins = renderRoomAdmins;
  renderRoomAdmins = async function() {
    // Mantener visible una pantalla de carga propia mientras se prepara la vista
    // final. El contenido provisional del renderizador base nunca se muestra.
    const adminView = featureView;
    const loadingShell = create("div", "ipchat-feature-view");
    loadingShell.append(
      create("h3", "", "Administradores de sala"),
      create("p", "ipchat-feature-note", "Preparando tus ajustes de administración…")
    );
    adminView.parentNode.insertBefore(loadingShell, adminView);
    adminView.style.display = "none";
    const restoreAdminView = () => {
      loadingShell.remove();
      if (featureView === adminView) adminView.style.display = "";
    };
    try {
    // La función base incrementa el contador una vez al comenzar.
    // Si el usuario cambia de sección durante una consulta, se descarta su resultado.
    const renderToken = roomAdminRenderToken + 1;
    await originalRenderRoomAdmins();
    if (renderToken !== roomAdminRenderToken || activeFeatureTab !== "admins") return;
    const roomCodeAtStart = currentRoom;
    if (!roomCodeAtStart || !featureView) return;
    const me = currentSession?.user?.id;
    if (featureView.dataset.adminCanModerate !== "true") return;
    const viewedKey = "ipchat:reports-viewed:" + me + ":" + roomCodeAtStart;
    const viewedAt = localStorage.getItem(viewedKey);

    const successorPanel = [...featureView.querySelectorAll(".ipchat-admin-panel")]
      .find(panel => panel.textContent.includes("CONTROL DEL SUCESOR"));
    const capacityPanel = featureView.querySelector(".ipchat-capacity-panel");
    const tabs = create("nav", "ipchat-saved-tabs");
    const successorTab = create("button", activeAdminSection === "admins" ? "active" : "", "CONTROL DEL SUCESOR");
    const capacityTab = create("button", activeAdminSection === "admins" ? "" : "active", "CUPO DE PARTICIPANTES");
    successorTab.type = capacityTab.type = "button";
    tabs.append(successorTab, capacityTab);
    const reportsTab = create("button", "ipchat-admin-reports-inside", "REPORTES RECIBIDOS");
    reportsTab.type = "button";
    if (capacityPanel) capacityPanel.appendChild(reportsTab);

    const setAdminSection = section => {
      activeAdminSection = section;
      successorTab.classList.toggle("active", section === "admins");
      capacityTab.classList.toggle("active", section !== "admins");
      const backButton = featureView.querySelector(":scope > .ipchat-feature-back");
      [...featureView.children].forEach(child => {
        if (child === backButton || child === pageTitle || child === tabs) return;
        if (child === successorPanel) child.classList.toggle("hidden", section !== "admins");
        else if (child === capacityPanel) child.classList.toggle("hidden", section === "admins");
        else child.classList.toggle("hidden", section === "capacity" || (section === "reports" && !child.matches(".ipchat-report-card, .ipchat-report-empty")));
      });
      if (capacityPanel) [...capacityPanel.children].forEach(child => {
        child.classList.toggle("hidden", section === "reports" && child !== reportsTab);
      });
      featureView.querySelectorAll(".ipchat-report-card, .ipchat-report-empty").forEach(card => {
        card.classList.toggle("hidden", section !== "reports");
      });
      reportsTab.textContent = section === "reports" ? "← VOLVER A CUPO" : "REPORTES RECIBIDOS";
      if (section === "reports") {
        localStorage.setItem(viewedKey, new Date().toISOString());
        window.ipchatRefreshReportBadge?.();
      }
    };
    successorTab.addEventListener("click", () => {
      if (activeAdminSection !== "admins") {
        activeAdminSection = "admins";
        void renderRoomAdmins();
      } else setAdminSection("admins");
    });
    capacityTab.addEventListener("click", () => setAdminSection("capacity"));
    reportsTab.addEventListener("click", () => {
      if (activeAdminSection === "reports") return setAdminSection("capacity");
      setAdminSection("reports");
      void renderRoomAdmins();
    });
    if (successorPanel) {
      successorPanel.classList.remove("ipchat-admin-panel");
      successorPanel.classList.add("ipchat-admin-successor-plain");
    }
    const pageTitle = featureView.querySelector(":scope > h3");
    if (pageTitle) pageTitle.after(tabs); else featureView.prepend(tabs);
    setAdminSection(activeAdminSection);
    // El contador se consulta en segundo plano; no bloquea la aparición de los ajustes.
    (async () => {
      try {
        let unreadQuery = db.from("user_reports").select("id", { count: "exact", head: true }).eq("room_code", roomCodeAtStart);
        if (viewedAt) unreadQuery = unreadQuery.gt("created_at", viewedAt);
        const { count: reportCount } = await unreadQuery;
        if (renderToken !== roomAdminRenderToken || activeFeatureTab !== "admins" || currentRoom !== roomCodeAtStart) return;
        if (adminReportBadge) {
          adminReportBadge.textContent = reportCount > 99 ? "99+" : String(reportCount || 0);
          adminReportBadge.classList.toggle("hidden", !reportCount);
        }
        window.ipchatRefreshReportBadge?.();
      } catch (error) {
        console.warn("No se pudo actualizar el contador de reportes:", error);
      }
    })();

    // La consulta de reportes es diferida: no se ejecuta al abrir Administración.
    // Solo se carga cuando la pestaña REPORTES RECIBIDOS está seleccionada.
    restoreAdminView();
    if (activeAdminSection !== "reports") return;
    const { data: reports, error } = await db.from("user_reports")
      .select("id,reporter_id,reported_user_id,message_id,reason,details,created_at")
      .eq("room_code", roomCodeAtStart)
      .order("created_at", { ascending: false })
      .limit(50);
    if (renderToken !== roomAdminRenderToken || activeFeatureTab !== "admins" || currentRoom !== roomCodeAtStart) return;
    if (error) {
      const errorNote = create("p", "ipchat-feature-error ipchat-report-empty", "No se pudieron cargar los reportes. Revisa los permisos de Supabase.");
      errorNote.classList.toggle("hidden", activeAdminSection !== "reports");
      featureView.appendChild(errorNote);
      return;
    }
    if (!reports?.length) {
      const emptyNote = create("p", "ipchat-feature-note ipchat-report-empty", "No hay reportes recibidos. Aquí aparecerá el historial.");
      emptyNote.classList.toggle("hidden", activeAdminSection !== "reports");
      featureView.appendChild(emptyNote);
      return;
    }
    const reportedMessageIds = [...new Set(reports.map(report => report.message_id).filter(Boolean))];
    let reportedMessages = [];
    if (reportedMessageIds.length) {
      const { data: messageRows } = await db.from("messages")
        .select("id,content,sender_name")
        .in("id", reportedMessageIds);
      if (renderToken !== roomAdminRenderToken || activeFeatureTab !== "admins" || currentRoom !== roomCodeAtStart) return;
      reportedMessages = messageRows || [];
    }
    const reportedMessageMap = new Map(reportedMessages.map(item => [item.id, item]));
    reports.forEach(report => {
      const card = create("article", "ipchat-admin-card ipchat-report-card");
      const message = reportedMessageMap.get(report.message_id) || messageCache.get(report.message_id);
      const menuWrap = create("div", "ipchat-saved-menu-wrap ipchat-report-menu-wrap");
      const menuButton = create("button", "ipchat-saved-menu-button", "⋮");
      menuButton.type = "button";
      const menu = create("div", "ipchat-saved-menu hidden");
      const deleteReport = create("button", "", "Borrar");
      deleteReport.type = "button";
      deleteReport.addEventListener("click", async () => {
        if (!window.confirm("¿Borrar este reporte del historial?")) return;
        deleteReport.disabled = true;
        const { error: deleteError } = await db.from("user_reports").delete().eq("id", report.id).eq("room_code", roomCodeAtStart);
        if (deleteError) {
          deleteReport.disabled = false;
          showToast("No se pudo borrar el reporte. Revisa los permisos de Supabase.");
          return;
        }
        showToast("Reporte eliminado del historial.");
        await renderRoomAdmins();
      });
      menuButton.addEventListener("click", event => { event.stopPropagation(); menu.classList.toggle("hidden"); });
      deleteReport.addEventListener("click", () => menu.classList.add("hidden"));
      menu.appendChild(deleteReport);
      menuWrap.append(menuButton, menu);
      card.append(menuWrap,
        create("strong", "", report.reason || "Reporte"),
        create("p", "ipchat-feature-note", "Detalles: " + (report.details || "Sin detalles adicionales.")),
        create("small", "ipchat-feature-note", "Mensaje: " + (message?.content || "Mensaje no disponible")),
        create("small", "ipchat-feature-note", "Enviado por: " + (message?.sender_name || "Usuario")),
        create("small", "ipchat-feature-note", report.created_at ? new Date(report.created_at).toLocaleString("es-CO") : "")
      );
      featureView.appendChild(card);
    });
    featureView.querySelectorAll(".ipchat-report-card, .ipchat-report-empty").forEach(card => {
      card.classList.toggle("hidden", activeAdminSection !== "reports");
    });
    if (activeAdminSection === "reports") {
      localStorage.setItem(viewedKey, new Date().toISOString());
      window.ipchatRefreshReportBadge?.();
    }
    } catch (adminRenderError) {
      console.error("Error preparando Administradores de sala:", adminRenderError);
      if (activeFeatureTab === "admins" && featureView === adminView) {
        const note = create("p", "ipchat-feature-error", "No se pudieron preparar los ajustes. Cierra y vuelve a abrir esta sección.");
        adminView.appendChild(note);
      }
    } finally {
      restoreAdminView();
    }
  };

  function stopVoiceCapture(onStopping) {
    if (voiceStopTimer) clearTimeout(voiceStopTimer);
    voiceStopTimer = null;

    if (!voiceRecorder || voiceRecorder.state === "inactive" || voiceFinalizing) return;

    // Bloquear una segunda acción antes de que llegue el evento onstop.
    voiceFinalizing = true;
    if (typeof onStopping === "function") onStopping();
    voiceRecorder.stop();
  }

  async function renderVoiceMessages() {
    featureView.append(
      create("h3", "", "Mensajes de voz"),
      create("p", "ipchat-feature-note", currentRoom ? "Audios privados de esta sala: solo sus integrantes pueden escucharlos." : "Entra a una sala para enviar y escuchar audios.")
    );
    if (!currentRoom) return;

    const roomAtStart = currentRoom;
    const controls = create("div", "ipchat-voice-controls");
    const record = create("button", "ipchat-feature-send", "● Grabar audio");
    record.type = "button";
    const status = create("p", "ipchat-feature-note", "Duración máxima: 90 segundos.");

    // Menú general de audios: el borrado personal queda guardado en Supabase.
    const management = create("div", "ipchat-voice-management");
    const managementButton = create("button", "ipchat-voice-menu-button", "⋮");
    managementButton.type = "button";
    managementButton.setAttribute("aria-label", "Opciones de audios");
    managementButton.setAttribute("aria-expanded", "false");
    const managementMenu = create("div", "ipchat-voice-menu hidden");
    const hideAllButton = create("button", "ipchat-voice-menu-item", "Borrar todos los audios para mí");
    hideAllButton.type = "button";
    hideAllButton.addEventListener("click", async () => {
      if (!currentRoom || currentRoom !== roomAtStart) return;
      if (!window.confirm("Esto ocultará todos los audios de esta sala solamente para tu cuenta. Los demás integrantes seguirán viéndolos. ¿Continuar?")) return;
      hideAllButton.disabled = true;
      hideAllButton.textContent = "Guardando…";
      try {
        const { data: voices, error: voicesError } = await db.from("ipchat_voice_messages")
          .select("id,room_code")
          .eq("room_code", roomAtStart);
        if (voicesError) throw voicesError;
        if (voices?.length) {
          const rows = voices.map(voice => ({
            voice_message_id: voice.id,
            room_code: roomAtStart,
            user_id: currentSession.user.id
          }));
          const { error: hideError } = await db.from("ipchat_hidden_voice_messages")
            .upsert(rows, { onConflict: "voice_message_id,user_id", ignoreDuplicates: true });
          if (hideError) throw hideError;
        }
        managementMenu.classList.add("hidden");
        managementButton.setAttribute("aria-expanded", "false");
        showToast("Los audios quedaron ocultos para tu cuenta.");
        await loadVoiceMessageList(list);
      } catch (error) {
        console.error("No se pudieron ocultar los audios:", error);
        showToast("No se pudieron borrar para ti. Ejecuta la migración de audios ocultos en Supabase.");
      } finally {
        hideAllButton.disabled = false;
        hideAllButton.textContent = "Borrar todos los audios para mí";
      }
    });
    managementButton.addEventListener("click", () => {
      const opening = managementMenu.classList.contains("hidden");
      managementMenu.classList.toggle("hidden", !opening);
      managementButton.setAttribute("aria-expanded", String(opening));
    });
    managementMenu.appendChild(hideAllButton);
    management.append(managementButton, managementMenu);
    const list = create("div", "ipchat-feature-results");

    record.addEventListener("click", async () => {
      if (voiceFinalizing || record.disabled) return;

      if (voiceRecorder?.state === "recording") {
        stopVoiceCapture(() => {
          record.disabled = true;
          record.textContent = "Procesando audio…";
          status.textContent = "Preparando el audio para enviarlo…";
        });
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        status.textContent = "Este navegador no admite grabación de audio.";
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (currentRoom !== roomAtStart || !currentSession?.user?.id) {
          stream.getTracks().forEach(track => track.stop());
          status.textContent = "La sala cambió. Vuelve a abrir Mensajes de voz.";
          return;
        }

        const mime = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"]
          .find(type => MediaRecorder.isTypeSupported(type));
        const recorder = new MediaRecorder(
          stream,
          mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : { audioBitsPerSecond: 32000 }
        );
        const chunks = [];
        const startedAt = Date.now();
        const senderId = currentSession.user.id;

        voiceStream = stream;
        voiceRecorder = recorder;
        voiceChunks = chunks;
        voiceStartedAt = startedAt;
        voiceFinalizing = false;

        recorder.ondataavailable = event => {
          if (event.data?.size) chunks.push(event.data);
        };

        recorder.onstop = async () => {
          if (voiceStopTimer) clearTimeout(voiceStopTimer);
          voiceStopTimer = null;

          const seconds = Math.max(1, Math.min(90, Math.round((Date.now() - startedAt) / 1000)));
          const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });

          stream.getTracks().forEach(track => track.stop());
          if (voiceStream === stream) voiceStream = null;
          if (voiceRecorder === recorder) voiceRecorder = null;
          voiceChunks = [];

          record.disabled = true;
          record.textContent = "Enviando audio…";
          status.textContent = "Enviando audio…";

          try {
            if (!blob.size || blob.size > 10 * 1024 * 1024) {
              status.textContent = "El audio está vacío o supera el límite de 10 MB.";
              return;
            }
            if (currentRoom !== roomAtStart || currentSession?.user?.id !== senderId) {
              status.textContent = "La sala o la sesión cambió. El audio no se envió.";
              return;
            }

            const ext = blob.type.includes("ogg") ? "ogg" : blob.type.includes("mp4") ? "m4a" : "webm";
            const path = roomAtStart + "/" + senderId + "/" + crypto.randomUUID() + "." + ext;
            const uploadMime = blob.type.includes("ogg")
              ? "audio/ogg"
              : blob.type.includes("mp4") ? "audio/mp4" : "audio/webm";

            const { error: uploadError } = await db.storage.from("ipchat-voice").upload(path, blob, {
              contentType: uploadMime,
              upsert: false
            });
            if (uploadError) {
              status.textContent = "No se pudo subir el audio. Revisa la migración v3 y los permisos del micrófono.";
              return;
            }

            const { error: insertError } = await db.from("ipchat_voice_messages").insert({
              room_code: roomAtStart,
              sender_id: senderId,
              object_path: path,
              duration_seconds: seconds
            });

            if (insertError) {
              await db.storage.from("ipchat-voice").remove([path]);
              status.textContent = "No se pudo guardar el mensaje de voz.";
              return;
            }

            status.textContent = "Audio enviado correctamente.";
            // La suscripción Realtime actualizará la lista. Esta carga sirve
            // también como respaldo si Realtime tarda en entregar el evento.
            await loadVoiceMessageList(list);
          } catch (error) {
            console.error("Error enviando audio:", error);
            status.textContent = "Ocurrió un error al enviar el audio. Inténtalo otra vez.";
          } finally {
            voiceFinalizing = false;
            record.disabled = false;
            record.textContent = "● Grabar audio";
          }
        };

        recorder.start(250);
        record.textContent = "■ Detener y enviar";
        status.textContent = "Grabando… pulsa detener para enviar.";
        voiceStopTimer = setTimeout(() => {
          stopVoiceCapture(() => {
            record.disabled = true;
            record.textContent = "Procesando audio…";
            status.textContent = "Se alcanzó el límite de 90 segundos. Enviando…";
          });
        }, 90000);
      } catch (error) {
        console.error("No se pudo iniciar la grabación:", error);
        status.textContent = "No se pudo acceder al micrófono. Revisa el permiso del navegador.";
        voiceStream?.getTracks().forEach(track => track.stop());
        voiceStream = null;
        voiceRecorder = null;
        voiceFinalizing = false;
        record.disabled = false;
        record.textContent = "● Grabar audio";
      }
    });

    controls.append(record, status, management);
    featureView.append(controls, list);
    await loadVoiceMessageList(list);
    await markFeatureRead("voice", roomAtStart);

    if (voiceChannel) {
      await db.removeChannel(voiceChannel);
      voiceChannel = null;
    }

    voiceChannel = db.channel("ipchat-voice-" + roomAtStart)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "ipchat_voice_messages",
        filter: "room_code=eq." + roomAtStart
      }, payload => {
        const voice = payload?.new;
        if (voice?.sender_id && voice.sender_id !== currentSession?.user?.id) {
          playMessageSound();
          showToast("Nuevo audio recibido en esta sala.");
        }
        loadVoiceMessageList(list);
      })
      .on("postgres_changes", {
        event: "DELETE",
        schema: "public",
        table: "ipchat_voice_messages",
        filter: "room_code=eq." + roomAtStart
      }, () => loadVoiceMessageList(list))
      .subscribe();
  }

  async function deleteVoiceMessage(voice, list, button) {
    if (!voice?.id || voice.sender_id !== currentSession?.user?.id) {
      return showToast("Solo puedes borrar tus propios audios.");
    }
    if (!window.confirm("¿Seguro que quieres borrar este audio para todos los integrantes de la sala?")) return;

    button.disabled = true;
    button.textContent = "Borrando…";

    const { error: fileError } = await db.storage.from("ipchat-voice").remove([voice.object_path]);
    if (fileError) {
      button.disabled = false;
      button.textContent = "🗑 Borrar audio";
      return showToast("No se pudo borrar el archivo de audio.");
    }

    const { error: rowError } = await db.from("ipchat_voice_messages")
      .delete()
      .eq("id", voice.id)
      .eq("sender_id", currentSession.user.id);

    if (rowError) {
      button.disabled = false;
      button.textContent = "🗑 Borrar audio";
      return showToast("El archivo se quitó, pero no se pudo borrar el registro. Intenta actualizar la lista.");
    }

    showToast("Audio borrado para todos.");
    await loadVoiceMessageList(list);
  }

  async function loadVoiceMessageList(list) {
    if (!currentRoom || !list?.isConnected) return;
    // Evita que dos recargas simultáneas (Realtime + envío manual)
    // dibujen dos veces el mismo audio.
    const loadId = (list._ipchatVoiceLoadId || 0) + 1;
    list._ipchatVoiceLoadId = loadId;
    const roomAtStart = currentRoom;
    list.replaceChildren();
    const { data, error } = await db.from("ipchat_voice_messages")
      .select("id,sender_id,object_path,duration_seconds,created_at")
      .eq("room_code", roomAtStart)
      .order("created_at", { ascending: false })
      .limit(500);
    if (list._ipchatVoiceLoadId !== loadId || currentRoom !== roomAtStart) return;
    if (error) {
      list.appendChild(create("p", "ipchat-feature-error", "No se pudieron cargar los audios. Ejecuta la migración v3."));
      return;
    }
    const { data: hiddenRows, error: hiddenError } = await db.from("ipchat_hidden_voice_messages")
      .select("voice_message_id")
      .eq("room_code", roomAtStart)
      .eq("user_id", currentSession.user.id);
    if (list._ipchatVoiceLoadId !== loadId || currentRoom !== roomAtStart) return;
    if (hiddenError) {
      list.appendChild(create("p", "ipchat-feature-error", "No se pudo consultar tu lista de audios ocultos. Ejecuta la migración correspondiente en Supabase."));
      return;
    }
    const hiddenIds = new Set((hiddenRows || []).map(row => row.voice_message_id));
    const visibleVoices = (data || []).filter(voice => !hiddenIds.has(voice.id));
    if (!visibleVoices.length) {
      list.appendChild(create("p", "ipchat-feature-note", "No hay audios visibles para ti en esta sala."));
      return;
    }
    // Preparar las URLs en paralelo para evitar esperas secuenciales.
    // Se conserva createSignedUrl, que ya funcionaba en esta aplicación.
    const signedResults = await Promise.all(visibleVoices.map(async voice => {
      const result = await db.storage.from("ipchat-voice")
        .createSignedUrl(voice.object_path, 3600);
      return { voice, signedUrl: result.data?.signedUrl, error: result.error };
    }));
    if (list._ipchatVoiceLoadId !== loadId || currentRoom !== roomAtStart) return;
    for (const result of signedResults) {
      if (list._ipchatVoiceLoadId !== loadId || currentRoom !== roomAtStart) return;
      const { voice, signedUrl, error: signedError } = result;
      if (signedError || !signedUrl) {
        console.warn("No se pudo preparar un audio:", signedError);
        continue;
      }
      const item = create("article", "ipchat-pinned-item");
      const owner = voice.sender_id === currentSession.user.id ? "Tú" : "Integrante";
      item.append(create("strong", "", owner + " · " + voice.duration_seconds + " s"));
      const audio = create("audio", "ipchat-voice-player");
      audio.controls = true;
      audio.preload = "none";
      audio.src = signedUrl;
      item.appendChild(audio);
      item.appendChild(create("small", "", formatTime(voice.created_at)));
      if (voice.sender_id === currentSession.user.id) {
        const actions = create("div", "ipchat-voice-item-actions");
        const menuButton = create("button", "ipchat-voice-menu-button ipchat-voice-item-menu-button", "⋮");
        menuButton.type = "button";
        menuButton.setAttribute("aria-label", "Opciones de este audio");
        menuButton.setAttribute("aria-expanded", "false");
        const menu = create("div", "ipchat-voice-menu hidden");
        const remove = create("button", "ipchat-voice-menu-item", "Borrar este audio para todos");
        remove.type = "button";
        remove.addEventListener("click", () => {
          menu.classList.add("hidden");
          deleteVoiceMessage(voice, list, remove);
        });
        menu.appendChild(remove);
        menuButton.addEventListener("click", () => {
          const opening = menu.classList.contains("hidden");
          menu.classList.toggle("hidden", !opening);
          menuButton.setAttribute("aria-expanded", String(opening));
        });
        actions.append(menuButton, menu);
        item.appendChild(actions);
      }
      list.appendChild(item);
    }
  }

  async function updateUnreadBadge() {
    if (!currentRoom || !currentSession?.user) return;
    const { data, error } = await db.rpc("ipchat_unread_count", { p_room_code: currentRoom });
    if (error) return;
    featureButton.textContent = "✉ Mensajes, voz y ajustes · " + (data || 0) + " sin leer";
    featureButton.classList.toggle("ipchat-has-unread", Number(data) > 0);
  }

  let pinnedViewMode = "messages";
  let pinnedRenderToken = 0;

  async function renderPinnedMessages() {
    // Limpia el contenido anterior y conserva únicamente el botón Volver.
    // Así cada cambio de pestaña o borrado pinta una sola vista.
    const backButton = featureView.querySelector(":scope > .ipchat-feature-back");
    featureView.replaceChildren();
    if (backButton) featureView.appendChild(backButton);

    const renderToken = ++pinnedRenderToken;
    const heading = create("h3", "", "Mensajes fijados");
    const tabs = create("nav", "ipchat-saved-tabs");
    const messagesTab = create("button", "", "Mensajes fijados");
    const imagesTab = create("button", "", "IMG GUARDADAS");
    [messagesTab, imagesTab].forEach(button => { button.type = "button"; });
    messagesTab.classList.toggle("active", pinnedViewMode === "messages");
    imagesTab.classList.toggle("active", pinnedViewMode === "images");
    messagesTab.addEventListener("click", () => {
      if (pinnedViewMode === "messages") return;
      pinnedViewMode = "messages";
      renderPinnedMessages();
    });
    imagesTab.addEventListener("click", () => {
      if (pinnedViewMode === "images") return;
      pinnedViewMode = "images";
      renderPinnedMessages();
    });
    tabs.append(messagesTab, imagesTab);
    featureView.append(heading, tabs);

    if (pinnedViewMode === "images") {
      renderSavedImages();
      return;
    }

    featureView.appendChild(create("p", "ipchat-feature-note",
      currentRoom ? "Elementos guardados de la sala " + currentRoom + "." : "Entra a una sala para consultar sus mensajes fijados."));
    if (!currentRoom) return;

    const { data, error } = await db.from("ipchat_pinned_messages")
      .select("id,message_id,pinned_by,created_at")
      .eq("room_code", currentRoom)
      .eq("pinned_by", currentSession.user.id)
      .order("created_at", { ascending: false })
      .limit(50);
    if (renderToken !== pinnedRenderToken) return;
    if (error) {
      featureView.appendChild(create("p", "ipchat-feature-error", "No se pudieron cargar los fijados."));
      return;
    }
    if (!data?.length) {
      featureView.appendChild(create("p", "ipchat-feature-note", "Todavía no hay mensajes fijados."));
      return;
    }

    for (const pin of data) {
      const { data: message } = await db.from("messages")
        .select("id,sender_name,content,created_at,attachment_url,attachment_type,attachment_name")
        .eq("id", pin.message_id).maybeSingle();
      if (renderToken !== pinnedRenderToken) return;
      if (!message) continue;

      // Quita de Mensajes fijados este elemento concreto, sin borrar el mensaje original.
      if (
        (message.sender_name || "").trim().toLowerCase() === "crl7" &&
        (message.content || "").trim().toLowerCase() === "hhjk"
      ) {
        await db.from("ipchat_pinned_messages")
          .delete()
          .eq("id", pin.id)
          .eq("pinned_by", currentSession.user.id);
        continue;
      }

      const item = create("article", "ipchat-pinned-item");
      item.append(
        create("strong", "", message.sender_name || "Usuario"),
        create("p", "", message.content || (message.attachment_url ? "Archivo adjunto" : "")),
        create("small", "", formatTime(message.created_at))
      );
      if (message.attachment_url && (message.attachment_type || "").startsWith("image/") &&
          (isSafeIpChatStorageUrl(message.attachment_url) || isIpChatPrivateAttachment(message.attachment_url))) {
        const preview = create("img", "ipchat-saved-image-preview");
        preview.alt = message.attachment_name || "Imagen del mensaje";
        item.appendChild(preview);
        resolveIpChatAttachmentUrl(message.attachment_url).then(url => {
          if (url && preview.isConnected) preview.src = url;
          else if (preview.isConnected) preview.alt = "Imagen privada no disponible";
        });
      }

      if (pin.pinned_by === currentSession.user.id) {
        const menuWrap = create("div", "ipchat-saved-menu-wrap");
        const menuButton = create("button", "ipchat-saved-menu-button", "⋮");
        const menu = create("div", "ipchat-saved-menu hidden");
        menuButton.type = "button";
        menuButton.setAttribute("aria-label", "Opciones del mensaje fijado");
        menuButton.addEventListener("click", event => {
          event.stopPropagation();
          document.querySelectorAll(".message-more-menu, .ipchat-saved-menu").forEach(openMenu => {
            if (openMenu !== menu) openMenu.classList.add("hidden");
          });
          menu.classList.toggle("hidden");
        });

        const copy = create("button", "", "Copiar");
        copy.type = "button";
        copy.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(message.content || message.attachment_url || "");
            showToast("Copiado.");
          } catch (_) { showToast("No se pudo copiar."); }
          menu.classList.add("hidden");
        });

        const remove = create("button", "", "Borrar");
        remove.type = "button";
        remove.addEventListener("click", async () => {
          remove.disabled = true;
          const { data: removed, error: removeError } = await db.from("ipchat_pinned_messages")
            .delete()
            .eq("id", pin.id)
            .eq("pinned_by", currentSession.user.id)
            .select("id");
          if (removeError || !removed?.length) {
            remove.disabled = false;
            showToast("No se pudo borrar. Puede que no tengas permiso para quitar este fijado.");
            return;
          }
          showToast("Elemento quitado de Mensajes fijados.");
          await renderPinnedMessages();
        });

        menu.append(copy, remove);
        menuWrap.append(menuButton, menu);
        item.appendChild(menuWrap);
      }
      featureView.appendChild(item);
    }
  }

  function renderSavedImages() {
    const key = "ipchat_saved_images_" + (currentSession?.user?.id || "guest");
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(key) || "[]"); } catch (_) {}
    if (!saved.length) {
      featureView.appendChild(create("p", "ipchat-feature-note", "Todavía no has guardado imágenes. Usa «Guardar imagen» debajo de una imagen del chat."));
      return;
    }
    saved.forEach((entry, index) => {
      const item = create("article", "ipchat-pinned-item ipchat-saved-image-item");
      const preview = create("img", "ipchat-saved-image-preview");
      preview.alt = entry.name || "Imagen guardada";
      resolveIpChatAttachmentUrl(entry.url).then(url => {
        if (url && preview.isConnected) preview.src = url;
        else if (preview.isConnected) preview.alt = "Imagen privada no disponible o sin permisos";
      });
      item.appendChild(preview);
      item.append(
        create("strong", "", entry.name || "Imagen guardada"),
        create("small", "", entry.room ? "Sala " + entry.room : "Imagen guardada")
      );

      const menuWrap = create("div", "ipchat-saved-menu-wrap");
      const menuButton = create("button", "ipchat-saved-menu-button", "⋮");
      const menu = create("div", "ipchat-saved-menu hidden");
      menuButton.type = "button";
      menuButton.setAttribute("aria-label", "Opciones de imagen");
      menuButton.addEventListener("click", event => {
          event.stopPropagation();
          document.querySelectorAll(".message-more-menu, .ipchat-saved-menu").forEach(openMenu => {
            if (openMenu !== menu) openMenu.classList.add("hidden");
          });
          menu.classList.toggle("hidden");
        });

      const remove = create("button", "", "Borrar");
      remove.type = "button";
      remove.addEventListener("click", () => {
        const latest = JSON.parse(localStorage.getItem(key) || "[]");
        const updated = latest.filter(image => image.url !== entry.url);
        localStorage.setItem(key, JSON.stringify(updated));
        showToast("Imagen borrada de tus guardadas.");
        renderPinnedMessages();
      });

      const download = create("button", "", "Descargar");
      download.type = "button";
      download.addEventListener("click", async () => {
        try {
          const downloadUrl = await resolveIpChatAttachmentUrl(entry.url);
          if (!downloadUrl) throw new Error("No tienes acceso a esta imagen.");
          const response = await fetch(downloadUrl);
          if (!response.ok) throw new Error("download");
          const blob = await response.blob();
          const objectUrl = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = objectUrl;
          link.download = entry.name || "imagen-ip-chat";
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        } catch (_) { showToast("No se pudo descargar la imagen."); }
        menu.classList.add("hidden");
      });

      const copy = create("button", "", "Copiar");
      copy.type = "button";
      copy.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(entry.url); showToast("Enlace de imagen copiado."); }
        catch (_) { showToast("No se pudo copiar el enlace."); }
        menu.classList.add("hidden");
      });

      menu.append(remove, download, copy);
      menuWrap.append(menuButton, menu);
      item.appendChild(menuWrap);
      featureView.appendChild(item);
    });
  }

  async function pinRoomMessage(message) {
    if (!currentRoom || !message?.id) return;
    const { error } = await db.from("ipchat_pinned_messages").insert({
      room_code: currentRoom, message_id: message.id, pinned_by: currentSession.user.id
    });
    if (error?.code === "23505") return showToast("Ese mensaje ya está fijado.");
    if (error) return showToast("No se pudo fijar. Ejecuta la migración avanzada.");
    showToast("Mensaje fijado.");
  }
  window.ipchatPinRoomMessage = pinRoomMessage;

  const customThemeKey = () => "ipchat:custom-theme:" + (currentSession?.user?.id || "guest");
  const customThemeDbName = "ipchat-custom-theme-store";
  let customThemeColor = "#101827";
  let customThemeImage = "";

  function openCustomThemeStore() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) return reject(new Error("IndexedDB no está disponible."));
      const request = indexedDB.open(customThemeDbName, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("images")) request.result.createObjectStore("images");
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("No se pudo abrir el almacenamiento de temas."));
    });
  }

  async function readCustomThemeImage(key) {
    const store = await openCustomThemeStore();
    return new Promise((resolve, reject) => {
      const request = store.transaction("images", "readonly").objectStore("images").get(key);
      request.onsuccess = () => { store.close(); resolve(typeof request.result === "string" ? request.result : ""); };
      request.onerror = () => { store.close(); reject(request.error); };
    });
  }

  async function writeCustomThemeImage(key, value) {
    const store = await openCustomThemeStore();
    return new Promise((resolve, reject) => {
      const transaction = store.transaction("images", "readwrite");
      if (value) transaction.objectStore("images").put(value, key);
      else transaction.objectStore("images").delete(key);
      transaction.oncomplete = () => { store.close(); resolve(true); };
      transaction.onerror = () => { store.close(); reject(transaction.error); };
      transaction.onabort = () => { store.close(); reject(transaction.error || new Error("No se pudo guardar el fondo.")); };
    });
  }

  async function loadPreferences() {
    const { data, error } = await db.from("ipchat_user_preferences")
      .select("do_not_disturb,theme")
      .eq("user_id", currentSession.user.id)
      .maybeSingle();
    if (!error && data) {
      dndEnabled = Boolean(data.do_not_disturb);
      currentTheme = ["dark","midnight","contrast","custom"].includes(data.theme) ? data.theme : "dark";
    }
    try {
    const storageKey = customThemeKey();
    const savedCustom = JSON.parse(localStorage.getItem(storageKey) || "{}");
    customThemeColor = /^#[0-9a-f]{6}$/i.test(savedCustom.color || "") ? savedCustom.color : "#101827";
    const legacyImage = typeof savedCustom.image === "string" && savedCustom.image.startsWith("data:image/") ? savedCustom.image : "";
    if (legacyImage) {
      try {
        await writeCustomThemeImage(storageKey, legacyImage);
        localStorage.setItem(storageKey, JSON.stringify({ color: customThemeColor }));
      } catch (migrationError) {
        console.warn("No se pudo migrar el fondo anterior:", migrationError);
      }
    }
    customThemeImage = await readCustomThemeImage(storageKey).catch(() => legacyImage);
  } catch (_) {
    customThemeColor = "#101827";
    customThemeImage = "";
  }
  applyTheme(currentTheme);
  }

  function applyTheme(theme) {
    const root = document.documentElement;
    root.dataset.ipchatTheme = theme;
    if (theme === "custom") {
      root.style.setProperty("--ipchat-custom-color", customThemeColor);
      if (customThemeImage) root.style.setProperty("--ipchat-custom-image", 'url("' + customThemeImage + '")');
      else root.style.removeProperty("--ipchat-custom-image");
    } else {
      root.style.removeProperty("--ipchat-custom-image");
    }
  }

  async function saveCustomTheme() {
    try {
      const storageKey = customThemeKey();
      localStorage.setItem(storageKey, JSON.stringify({ color: customThemeColor }));
      await writeCustomThemeImage(storageKey, customThemeImage);
      applyTheme(currentTheme);
      return true;
    } catch (error) {
      console.error("No se pudo guardar el tema personalizado:", error);
      showToast("No se pudo guardar el fondo en este dispositivo. Inténtalo con otra imagen.");
      return false;
    }
  }

  async function savePreferences() {
    const { error } = await db.from("ipchat_user_preferences").upsert({
      user_id: currentSession.user.id,
      do_not_disturb: dndEnabled,
      theme: currentTheme,
      updated_at: new Date().toISOString()
    }, { onConflict: "user_id" });
    if (error) showToast("No se pudieron guardar tus preferencias. Ejecuta la migración avanzada.");
  }

  function renderFeatureSettings() {
    const privateRoomShortcut = create("button", "ipchat-feature-back ipchat-settings-back", "🔒");
    privateRoomShortcut.type = "button";
    privateRoomShortcut.setAttribute("aria-label", "Cambiar clave privada");
    privateRoomShortcut.title = "Cambiar clave privada";
    privateRoomShortcut.addEventListener("click", () => renderPrivateCodeSettings());
    featureView.appendChild(privateRoomShortcut);
    featureView.appendChild(create("h3", "", "Tu cuenta y opciones"));
    featureView.appendChild(create("p", "ipchat-settings-group-title", "PERFIL"));
    const profileAction = create("button", "ipchat-feature-user ipchat-settings-action", "👤 Mi perfil · Editar nombre y foto →");
    profileAction.type = "button";
    profileAction.addEventListener("click", () => {
      const profileButton = document.getElementById("ipchatProfileButton");
      if (profileButton) profileButton.click();
      else showToast("El perfil no está disponible en este momento.");
    });
    featureView.appendChild(profileAction);
    featureView.appendChild(create("p", "ipchat-settings-group-title", "NOTIFICACIONES"));
    const pushAction = create("button", "ipchat-feature-user ipchat-settings-action", "🔔 Configurar avisos push →");
    pushAction.type = "button";
    pushAction.addEventListener("click", () => {
      // Cerrar el panel para que los avisos y errores no queden ocultos detrás del modal.
      closeFeatureModal();
      // La solicitud de permiso se ejecuta directamente desde este clic del usuario.
      configureIpchatPush();
    });
    featureView.appendChild(pushAction);
    featureView.appendChild(create("p", "ipchat-settings-group-title", "SEGURIDAD DE TU CUENTA"));
    const privateCodeAction = create("button", "ipchat-feature-user ipchat-settings-action", "🔒 Cambiar contraseña");
    privateCodeAction.type = "button";
    privateCodeAction.setAttribute("aria-label", "Cambiar contraseña del correo");
    privateCodeAction.title = "Cambiar contraseña del correo";
    privateCodeAction.addEventListener("click", () => renderAccountSecurity());
    featureView.appendChild(privateCodeAction);
    featureView.appendChild(create("p", "ipchat-settings-group-title", "PREFERENCIAS"));
    const dndLabel = create("label", "ipchat-feature-setting");
    const dnd = create("input");
    dnd.type = "checkbox";
    dnd.checked = dndEnabled;
    dnd.addEventListener("change", async () => {
      dndEnabled = dnd.checked;
      await savePreferences();
      showToast(dndEnabled ? "No molestar activado." : "No molestar desactivado.");
    });
    dndLabel.append(dnd, create("span", "", "No molestar (silencia sonidos y avisos emergentes)"));
    featureView.appendChild(dndLabel);

    const themeLabel = create("label", "ipchat-feature-setting");
    themeLabel.appendChild(create("span", "", "Tema visual"));
    const theme = create("select", "ipchat-feature-input");
    [["dark","Oscuro"],["midnight","Medianoche"],["contrast","Alto contraste"],["custom","Personalizado"]].forEach(([value,label]) => {
      const option = create("option", "", label);
      option.value = value;
      theme.appendChild(option);
    });
    theme.value = currentTheme;
    const customControls = create("div", "ipchat-custom-theme-controls");
    const colorLabel = create("label", "ipchat-custom-theme-control");
    colorLabel.appendChild(create("span", "", "Buscar color por nombre"));
    const paletteSearch = create("input", "ipchat-feature-input");
    paletteSearch.type = "search";
    paletteSearch.placeholder = "Ej.: azul, verde, morado, negro…";
    paletteSearch.setAttribute("list", "ipchatColorPalette");
    paletteSearch.setAttribute("aria-label", "Buscar color por nombre");
    const palette = document.createElement("datalist");
    palette.id = "ipchatColorPalette";
    const namedColors = {
      "rojo":"#d64545","rojo oscuro":"#7f1d1d","coral":"#ff7f50","naranja":"#f28c28",
      "amarillo":"#f2c94c","dorado":"#c6a15b","verde":"#2e8b57","verde oscuro":"#14532d",
      "menta":"#98ffcc","turquesa":"#40e0d0","cian":"#00bcd4","azul":"#2878d0",
      "azul cielo":"#87ceeb","azul oscuro":"#102a43","marino":"#001f3f","morado":"#805ad5",
      "lila":"#b8a1e3","violeta":"#6f42c1","rosado":"#e88ab8","fucsia":"#d946a6",
      "blanco":"#ffffff","gris":"#808080","gris oscuro":"#343a40","plata":"#c0c0c0",
      "negro":"#101010","cafe":"#795548","marron":"#795548","beige":"#d8c3a5"
    };
    Object.keys(namedColors).forEach(name => {
      const option = document.createElement("option");
      option.value = name.charAt(0).toUpperCase() + name.slice(1);
      palette.appendChild(option);
    });
    const colorPreview = create("span", "ipchat-color-preview");
    colorPreview.style.backgroundColor = customThemeColor;
    colorLabel.append(paletteSearch, palette, colorPreview);
    paletteSearch.addEventListener("input", async () => {
      const key = paletteSearch.value.trim().toLocaleLowerCase("es");
      const color = namedColors[key];
      if (!color) return;
      customThemeColor = color;
      colorPreview.style.backgroundColor = color;
      if (currentTheme === "custom") applyTheme("custom");
      if (await saveCustomTheme()) showToast("Color " + key + " aplicado.");
    });
    paletteSearch.addEventListener("change", () => {
      const key = paletteSearch.value.trim().toLocaleLowerCase("es");
      if (!namedColors[key]) {
        paletteSearch.value = "";
        showToast("Elige un color de la lista de sugerencias.");
      }
    });
    const imageLabel = create("label", "ipchat-custom-theme-control ipchat-custom-theme-upload");
    imageLabel.appendChild(create("span", "", "Foto de fondo"));
    const imageInput = create("input", "ipchat-feature-input");
    imageInput.type = "file";
    imageInput.accept = "image/jpeg,image/png,image/webp";
    imageInput.setAttribute("aria-label", "Subir mi foto de fondo");
    imageLabel.appendChild(imageInput);
    const imageHint = create("small", "ipchat-feature-note", customThemeImage ? "Ya tienes una foto de fondo guardada." : "Elige una foto JPG, PNG o WEBP de hasta 1,5 MB.");
    const removeImage = create("button", "ipchat-feature-back", "Quitar foto y usar solo color");
    removeImage.type = "button";
    removeImage.addEventListener("click", async () => {
      customThemeImage = "";
      if (!await saveCustomTheme()) return;
      imageHint.textContent = "Foto quitada. Se usará el color elegido.";
      imageInput.value = "";
      showToast("Fondo actualizado.");
    });
    imageInput.addEventListener("change", () => {
      const file = imageInput.files?.[0];
      if (!file) return;
      if (!["image/jpeg","image/png","image/webp"].includes(file.type)) {
        imageInput.value = "";
        return showToast("Usa una imagen JPG, PNG o WEBP.");
      }
      if (file.size > 1.5 * 1024 * 1024) {
        imageInput.value = "";
        return showToast("La foto debe pesar máximo 1,5 MB.");
      }
      const reader = new FileReader();
      reader.onload = () => {
        const image = new Image();
        image.onload = async () => {
          const canvas = document.createElement("canvas");
          const scale = Math.min(1, 1920 / Math.max(image.width, image.height));
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          const context = canvas.getContext("2d");
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          customThemeImage = canvas.toDataURL("image/jpeg", 0.78);
          if (!await saveCustomTheme()) return;
          imageHint.textContent = "Tu foto está guardada como fondo personalizado.";
          showToast("Foto de fondo actualizada.");
        };
        image.onerror = () => showToast("No se pudo leer esa imagen.");
        image.src = String(reader.result || "");
      };
      reader.onerror = () => showToast("No se pudo cargar la foto.");
      reader.readAsDataURL(file);
    });
    customControls.append(colorLabel, imageLabel, imageHint, removeImage);
    const updateCustomControls = () => {
      customControls.classList.toggle("hidden", theme.value !== "custom");
    };
    theme.addEventListener("change", async () => {
      currentTheme = theme.value;
      applyTheme(currentTheme);
      updateCustomControls();
      await savePreferences();
    });
    themeLabel.appendChild(theme);
    featureView.append(themeLabel, customControls);
    updateCustomControls();

    featureView.appendChild(create("p", "ipchat-settings-group-title", "DATOS DE LA SALA"));
    const clearGroup = create("div", "ipchat-settings-clear-group");
    clearGroup.appendChild(create("p", "ipchat-feature-note", "El propietario puede borrar el historial completo de la sala para todos."));
    clearButton.textContent = "🗑 Borrar historial de todos";
    clearButton.title = "Borrar todo el historial de la sala para todos (solo propietario)";
    clearButton.classList.toggle("hidden", !isCurrentRoomOwner || !currentRoom);
    clearButton.disabled = !isCurrentRoomOwner || !currentRoom;
    clearGroup.appendChild(clearButton);
    featureView.appendChild(clearGroup);

    const clearMineGroup = create("div", "ipchat-settings-clear-group ipchat-settings-clear-personal");
    clearMineGroup.appendChild(create("p", "ipchat-feature-note", "Borra los mensajes antiguos solo de tu vista. Los demás integrantes seguirán viendo su historial normalmente."));
    const clearMineButton = create("button", "ipchat-feature-send ipchat-clear-personal-button", "🗑 Borrar mi historial");
    clearMineButton.type = "button";
    clearMineButton.disabled = !currentRoom;
    clearMineButton.addEventListener("click", async () => {
      if (!currentRoom || !currentSession?.user?.id) return;
      if (!window.confirm("¿Quieres borrar de tu vista todos los mensajes anteriores de esta sala? Los demás integrantes no perderán sus mensajes.")) return;
      clearMineButton.disabled = true;
      clearMineButton.textContent = "Borrando…";
      try {
        const { data: clearedAt, error: clearMineError } = await db.rpc("ipchat_clear_my_room_history", {
          p_room_code: currentRoom
        });
        if (clearMineError) throw clearMineError;
        currentRoomHistoryClearedAt = clearedAt || new Date().toISOString();
        messagesList.replaceChildren();
        conversationStart.classList.remove("hidden");
        showToast("Tu historial personal se borró. Los demás conservan sus mensajes.");
      } catch (error) {
        console.error("No se pudo borrar el historial personal:", error);
        showToast(error.message || "No se pudo borrar tu historial personal.");
      } finally {
        clearMineButton.disabled = false;
        clearMineButton.textContent = "🗑 Borrar mi historial";
      }
    });
    clearMineGroup.appendChild(clearMineButton);
    featureView.appendChild(clearMineGroup);

    const exportButton = create("button", "ipchat-feature-send", "Exportar historial de esta sala");
    exportButton.type = "button";
    exportButton.disabled = !currentRoom;
    exportButton.addEventListener("click", exportRoomHistory);
    featureView.appendChild(exportButton);
    featureView.appendChild(create("p", "ipchat-feature-note", "La exportación se descarga en tu dispositivo. No se envía a terceros."));

    featureView.appendChild(create("p", "ipchat-settings-group-title", "SALIR"));
    const leaveRoomAction = create("button", "ipchat-feature-user ipchat-settings-action", "← Salir de esta sala");
    leaveRoomAction.type = "button";
    leaveRoomAction.addEventListener("click", () => {
      if (!window.confirm("¿Quieres salir de esta sala?")) return;
      closeFeatureModal();
      document.getElementById("leaveButton")?.click();
    });
    featureView.appendChild(leaveRoomAction);

    const signOutAction = create("button", "ipchat-feature-user ipchat-settings-action ipchat-settings-danger", "↪ Cerrar sesión");
    signOutAction.type = "button";
    signOutAction.addEventListener("click", () => {
      if (!window.confirm("¿Quieres cerrar tu sesión en este dispositivo?")) return;
      closeFeatureModal();
      document.getElementById("sidebarSignOut")?.click();
    });
    featureView.appendChild(signOutAction);
  }

  async function exportRoomHistory() {
    if (!currentRoom) return;
    const { data, error } = await db.from("messages")
      .select("sender_name,content,created_at,attachment_name")
      .eq("room_code", currentRoom)
      .order("created_at", { ascending: true })
      .limit(5000);
    if (error) return showToast("No se pudo exportar el historial.");
    const lines = (data || []).map(item => {
      const date = new Date(item.created_at).toLocaleString("es-CO");
      return "[" + date + "] " + (item.sender_name || "Usuario") + ": " +
        (item.content || "") + (item.attachment_name ? " [Adjunto: " + item.attachment_name + "]" : "");
    });
    const blob = new Blob(["IP CHAT · SALA " + currentRoom + "\n\n" + lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = create("a");
    link.href = url;
    link.download = "ipchat-sala-" + currentRoom + "-historial.txt";
    link.click();
    URL.revokeObjectURL(url);
    showToast("Historial exportado.");
  }

  // Añade el acceso al centro sin modificar el orden ni el diseño del encabezado móvil.
  // Acceso desde el menú lateral: no altera la barra de búsqueda móvil.
  const mobileAccount = document.querySelector(".mobile-drawer-account") || document.querySelector(".sidebar-bottom");
  const featureButton = create("button", "leave-button ipchat-feature-side", "✉ Mensajes, voz y ajustes");
  featureButton.type = "button";
  featureButton.addEventListener("click", () => {
    document.getElementById("chatApp")?.classList.remove("mobile-menu-open");
    openFeatureModal("private");
  });
  // El acceso a Privados ya está en la navegación principal; no duplicarlo en el lateral.

  // Mantiene los indicadores de lectura de mensajes entrantes en tiempo real.
  const originalRenderMessage = renderMessage;
  renderMessage = function(message, isRealtime = false) {
    originalRenderMessage(message, isRealtime);
    if (isRealtime && message?.sender_user_id && message.sender_user_id !== currentSession?.user?.id) {
      if (!document.hidden && document.hasFocus()) {
        db.rpc("ipchat_mark_room_read", { p_room_code: currentRoom })
          .then(() => updateUnreadBadge())
          .then(() => refreshReadIndicators());
      } else {
        updateUnreadBadge();
      }
    }
  };

  // Silenciar notificaciones y sonidos cuando la cuenta activa No molestar.
  const originalNotify = notifyIncomingMessage;
  notifyIncomingMessage = function(message) {
    if (dndEnabled) return;
    originalNotify(message);
  };

  // Recibos de lectura para mensajes de sala: registra únicamente los mensajes
  // que esta cuenta ha cargado y muestra "Visto" al autor cuando otro miembro lee.
  async function markRoomMessagesRead() {
    if (!currentRoom || !currentSession?.user) return;
    if (document.hidden || !document.hasFocus()) return;
    await db.rpc("ipchat_mark_room_read", { p_room_code: currentRoom });
    await updateUnreadBadge();
  }

  async function refreshReadIndicators() {
    if (!currentRoom || !currentSession?.user) return;
    const ownMessages = [...messageCache.values()]
      .filter(item => item.sender_user_id === currentSession.user.id);
    if (!ownMessages.length) return;
    const ownIds = ownMessages.map(item => item.id);
    const [{ data: members, error: membersError }, { data: reads, error: readsError }] = await Promise.all([
      db.rpc("ipchat_room_admin_members", { p_room_code: currentRoom }),
      db.from("ipchat_message_reads").select("message_id,reader_id").in("message_id", ownIds)
    ]);
    if (membersError || readsError) return;
    const audience = (members || [])
      .map(member => member.member_id)
      .filter(userId => userId && userId !== currentSession.user.id);
    const readMap = new Map();
    (reads || []).forEach(item => {
      if (item.reader_id !== currentSession.user.id) {
        if (!readMap.has(item.message_id)) readMap.set(item.message_id, new Set());
        readMap.get(item.message_id).add(item.reader_id);
      }
    });
    ownIds.forEach(id => {
      const row = messagesList.querySelector('[data-message-id="' + id + '"]');
      const footer = row?.querySelector(".message-footer");
      if (!footer) return;
      let label = footer.querySelector(".ipchat-read-label");
      if (!label) {
        label = create("span", "ipchat-read-label", "✓ Visto");
        footer.appendChild(label);
      }
      const seen = readMap.get(id) || new Set();
      const allSeen = audience.length > 0 && audience.every(userId => seen.has(userId));
      label.textContent = allSeen ? "✓✓ Visto" : "✓ Visto";
    });
  }

  const originalLoadPreviousMessages = loadPreviousMessages;
  loadPreviousMessages = async function(options = {}) {
    // Conservar opciones como { merge: true } para que la carga rápida
    // no borre mensajes que llegaron por Realtime mientras se consulta el historial.
    await originalLoadPreviousMessages(options);
    await markRoomMessagesRead();
    await refreshReadIndicators();
  };

  const originalConnect = connectToRoom;
  connectToRoom = async function(options = {}) {
    // Primero esperar el canal, el perfil y la carga inicial de mensajes.
    await originalConnect(options);

    // Mostrar la sala ya conectada sin esperar tareas secundarias.
    joinScreen.classList.add("hidden");
    chatApp.classList.remove("hidden");
    messageInput.focus();

    // Preferencias y contadores se actualizan en segundo plano.
    Promise.allSettled([
      loadPreferences(),
      refreshReadIndicators(),
      updateUnreadBadge()
    ]).then(results => {
      results.forEach((result, index) => {
        if (result.status === "rejected") {
          console.warn("No se pudo completar una tarea secundaria de la sala:", index, result.reason);
        }
      });
    });
  };

  // Al salir de una sala, cerrar también su canal Realtime de audios.
  // Evita mantener suscripciones de una sala que ya no está abierta.
  const originalLeaveRoomWithVoiceCleanup = leaveRoom;
  leaveRoom = async function() {
    // Cancelar de inmediato conexiones pendientes, incluso mientras se cierra el canal de voz.
    roomConnectionToken++;
    if (voiceRecorder?.state === "recording") {
      try { voiceRecorder.stop(); } catch (error) {
        console.warn("No se pudo detener la grabación al salir:", error);
      }
    }
    voiceStream?.getTracks().forEach(track => track.stop());
    voiceStream = null;
    voiceRecorder = null;
    voiceChunks = [];
    if (voiceStopTimer) clearTimeout(voiceStopTimer);
    voiceStopTimer = null;
    if (voiceChannel) {
      try { await db.removeChannel(voiceChannel); } catch (error) {
        console.warn("No se pudo cerrar el canal de audios:", error);
      }
      voiceChannel = null;
    }
    await originalLeaveRoomWithVoiceCleanup();
  };

  db.auth.onAuthStateChange(event => {
    if (event === "SIGNED_OUT") privateAccessUnlocked = false;
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      markRoomMessagesRead();
      refreshReadIndicators();
    } else {
      updateUnreadBadge();
    }
  });
  // Actualiza ✓ / ✓✓ mientras el chat permanece abierto.
  window.setInterval(() => {
    if (!document.hidden && currentRoom) refreshReadIndicators();
  }, 8000);

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeFeatureModal();
  });
})();


/* =========================================================
   RECUPERACIÓN DE CONTRASEÑA Y SESIONES
   ========================================================= */
(() => {
  if (!db) return;
  const login = document.getElementById("loginForm");
  if (!login || document.getElementById("ipchatForgotPassword")) return;

  const forgot = document.createElement("button");
  forgot.id = "ipchatForgotPassword";
  forgot.type = "button";
  forgot.className = "ipchat-forgot-password";
  forgot.textContent = "¿Olvidaste tu contraseña?";
  forgot.addEventListener("click", async () => {
    const email = document.getElementById("loginEmail")?.value.trim();
    if (!email) {
      setAuthMessage("Escribe tu correo para enviarte el enlace de recuperación.", true);
      document.getElementById("loginEmail")?.focus();
      return;
    }
    forgot.disabled = true;
    try {
      const { error } = await db.auth.resetPasswordForEmail(email, {
        redirectTo: IPCHAT_PUBLIC_URL
      });
      setAuthMessage(error
        ? "No se pudo enviar el enlace: " + error.message
        : "Si el correo está registrado, recibirás un mensaje de IP CHAT. Abre el correo y pulsa el enlace para aceptar el cambio de contraseña. Revisa también spam.");
    } catch (error) {
      setAuthMessage("No se pudo solicitar la recuperación. Comprueba tu conexión e inténtalo otra vez.", true);
    } finally {
      forgot.disabled = false;
    }
  });
  login.appendChild(forgot);

  let recoveryModal;
  function showRecoveryForm() {
    if (recoveryModal) return recoveryModal.classList.remove("hidden");
    recoveryModal = document.createElement("section");
    recoveryModal.className = "ipchat-feature-modal";
    recoveryModal.innerHTML = "";
    const card = document.createElement("div");
    card.className = "ipchat-feature-card";
    const title = document.createElement("h3");
    title.textContent = "Restablecer contraseña";
    const input = document.createElement("input");
    input.type = "password";
    input.minLength = 8;
    input.autocomplete = "new-password";
    input.placeholder = "Nueva contraseña (mínimo 8)";
    input.className = "ipchat-feature-input";
    const confirmInput = document.createElement("input");
    confirmInput.type = "password";
    confirmInput.minLength = 8;
    confirmInput.autocomplete = "new-password";
    confirmInput.placeholder = "Confirma la nueva contraseña";
    confirmInput.className = "ipchat-feature-input";
    const save = document.createElement("button");
    save.type = "button";
    save.className = "ipchat-feature-send";
    save.textContent = "Guardar nueva contraseña";
    const message = document.createElement("p");
    message.className = "ipchat-feature-note";
    save.addEventListener("click", async () => {
      if (input.value.length < 8) { message.textContent = "Usa al menos 8 caracteres."; return; }
      if (input.value !== confirmInput.value) { message.textContent = "Las contraseñas no coinciden."; confirmInput.focus(); return; }
      save.disabled = true;
      const { error } = await db.auth.updateUser({ password: input.value });
      save.disabled = false;
      if (error) { message.textContent = "No se pudo actualizar: " + error.message; return; }
      input.value = ""; confirmInput.value = "";
      message.textContent = "Contraseña actualizada. Volviendo al inicio de sesión…";
      await db.auth.signOut();
      currentSession = null; showAuthState();
      setAuthMessage("Tu contraseña fue cambiada. Inicia sesión con la nueva contraseña.");
      recoveryModal?.classList.add("hidden");
    });
    card.append(title, input, confirmInput, save, message);
    recoveryModal.appendChild(card);
    document.body.appendChild(recoveryModal);
  }

  db.auth.onAuthStateChange(event => {
    if (event === "PASSWORD_RECOVERY") showRecoveryForm();
  });
})();


/* =========================================================
   VISOR DE IMÁGENES A PANTALLA COMPLETA
   ========================================================= */
(() => {
  let viewer;
  let viewerImage;
  function openImageViewer(image) {
    if (!viewer) {
      viewer = document.createElement("div");
      viewer.className = "ipchat-image-viewer";
      viewer.setAttribute("role", "dialog");
      viewer.setAttribute("aria-modal", "true");
      viewer.setAttribute("aria-label", "Vista ampliada de imagen");
      const close = document.createElement("button");
      close.type = "button";
      close.className = "ipchat-image-viewer-close";
      close.textContent = "×";
      close.setAttribute("aria-label", "Cerrar imagen");
      viewerImage = document.createElement("img");
      viewerImage.alt = "";
      viewer.append(close, viewerImage);
      close.addEventListener("click", () => viewer.classList.remove("open"));
      viewer.addEventListener("click", event => {
        if (event.target === viewer) viewer.classList.remove("open");
      });
      document.body.appendChild(viewer);
    }
    viewerImage.src = image.src;
    viewerImage.alt = image.alt || "Imagen compartida";
    viewer.classList.add("open");
  }
  document.addEventListener("click", event => {
    const image = event.target.closest(".message-image");
    if (image && (isSafeIpChatStorageUrl(image.src) || isSafeIpChatSignedFileUrl(image.src))) openImageViewer(image);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") viewer?.classList.remove("open");
  });
})();


/* IP CHAT — SINCRONIZAR CHAT PRIVADO CON EL TECLADO DEL TELÉFONO */
(() => {
  const modalId = "ipchatFeatureModal";
  let activeInput = null;
  let resizeFrame = 0;

  function syncPrivateViewport() {
    const modal = document.getElementById(modalId);
    if (!modal || modal.classList.contains("hidden")) return;
    const viewport = window.visualViewport;
    const height = viewport ? Math.round(viewport.height) : window.innerHeight;
    const top = viewport ? Math.max(0, Math.round(viewport.offsetTop)) : 0;
    modal.style.setProperty("--ipchat-visual-height", height + "px");
    modal.style.setProperty("--ipchat-visual-top", top + "px");
    const keyboardOpen = Boolean(activeInput && viewport && window.innerHeight - viewport.height > 110);
    modal.classList.toggle("ipchat-keyboard-open", keyboardOpen);
    if (keyboardOpen) {
      const list = modal.querySelector(".ipchat-dm-messages");
      if (list) list.scrollTop = list.scrollHeight;
    }
  }

  function queueSync() {
    if (resizeFrame) cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      syncPrivateViewport();
    });
  }

  document.addEventListener("focusin", event => {
    if (event.target.matches("#ipchatFeatureModal .ipchat-dm-form textarea")) {
      activeInput = event.target;
      queueSync();
      window.setTimeout(queueSync, 120);
      window.setTimeout(queueSync, 320);
    }
  });

  document.addEventListener("focusout", event => {
    if (event.target === activeInput) {
      activeInput = null;
      window.setTimeout(queueSync, 100);
    }
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", queueSync);
    window.visualViewport.addEventListener("scroll", queueSync);
  }
  window.addEventListener("resize", queueSync);
  document.addEventListener("click", event => {
    if (event.target.closest("#ipchatFeatureModal .ipchat-dm-form")) queueSync();
    if (event.target.closest("#ipchatFeatureModal .ipchat-feature-back")) activeInput = null;
  });
  // Vigila únicamente el modal de funciones. Observar todas las clases del
  // documento hacía que cada cambio visual del chat activara sincronizaciones
  // del teclado aunque el modal privado estuviera cerrado.
  let modalObserver = null;
  const bodyObserver = new MutationObserver(() => {
    const modal = document.getElementById(modalId);
    if (!modal || modalObserver) return;
    modalObserver = new MutationObserver(queueSync);
    modalObserver.observe(modal, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"]
    });
    bodyObserver.disconnect();
    queueSync();
  });
  bodyObserver.observe(document.body, { childList: true });
  const existingModal = document.getElementById(modalId);
  if (existingModal) {
    modalObserver = new MutationObserver(queueSync);
    modalObserver.observe(existingModal, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"]
    });
    bodyObserver.disconnect();
  }
  queueSync();
})();


/* IP CHAT — AJUSTAR LA SALA PRINCIPAL AL TECLADO DEL TELÉFONO */
(() => {
  const app = document.getElementById("chatApp");
  const input = document.getElementById("messageInput");
  if (!app || !input) return;

  let focused = false;
  let frame = 0;

  function syncRoomViewport() {
    if (window.innerWidth > 700) return;
    const viewport = window.visualViewport;
    const height = viewport ? Math.round(viewport.height) : window.innerHeight;
    const top = viewport ? Math.max(0, Math.round(viewport.offsetTop)) : 0;

    app.style.setProperty("--ipchat-room-visual-height", height + "px");
    app.style.setProperty("--ipchat-room-visual-top", top + "px");

    const keyboardOpen = Boolean(focused && viewport && (window.innerHeight - viewport.height > 80 || viewport.height < window.screen.height * 0.72));
    app.classList.toggle("ipchat-room-keyboard-open", keyboardOpen);

    if (keyboardOpen) {
      const area = document.getElementById("messagesArea");
      if (area) area.scrollTop = area.scrollHeight;
    }
  }

  function queueSync() {
    if (frame) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = 0;
      syncRoomViewport();
    });
  }

  document.addEventListener("focusin", event => {
    if (event.target === input) {
      focused = true;
      queueSync();
      window.setTimeout(queueSync, 120);
      window.setTimeout(queueSync, 320);
    }
  });

  document.addEventListener("focusout", event => {
    if (event.target === input) {
      window.setTimeout(() => {
        focused = document.activeElement === input;
        queueSync();
      }, 120);
    }
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", queueSync);
    window.visualViewport.addEventListener("scroll", queueSync);
  }
  window.addEventListener("resize", queueSync);
  document.addEventListener("click", event => {
    if (event.target.closest("#messageForm")) {
      window.setTimeout(queueSync, 80);
      window.setTimeout(queueSync, 260);
    }
  });

  queueSync();
})();
  
// Restaurar la sesión guardada cuando todos los módulos y variables ya están inicializados.
restoreAuthSession();
