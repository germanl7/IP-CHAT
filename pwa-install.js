"use strict";

/* IP CHAT — instalación PWA para Android y iPhone */
(() => {
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone = window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  // Registrar el service worker para habilitar la instalación y las notificaciones.
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js", { scope: "./" })
        .catch(error => console.error("No se pudo registrar el service worker:", error));
    });
  }

  const button = document.getElementById("installAppButton");
  if (!button || isStandalone) {
    if (button && isStandalone) button.hidden = true;
    return;
  }

  let installPrompt = null;

  // Mostrar siempre el acceso: iOS requiere instalación manual desde Safari.
  button.hidden = false;
  button.textContent = isIOS ? "CÓMO INSTALAR IP CHAT" : "↓ INSTALAR IP CHAT";

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installPrompt = event;
    button.hidden = false;
    button.textContent = "↓ INSTALAR IP CHAT";
  });

  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    button.hidden = true;
  });

  button.addEventListener("click", async () => {
    if (isIOS) {
      alert("Para instalar IP CHAT en tu iPhone:\n\n1. Abre esta página en Safari.\n2. Pulsa el botón Compartir.\n3. Selecciona «Añadir a pantalla de inicio».\n4. Pulsa «Añadir».");
      return;
    }

    if (installPrompt) {
      installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice?.outcome === "accepted") button.hidden = true;
      installPrompt = null;
      return;
    }

    alert("Si estás en Android, abre IP CHAT en Chrome, pulsa el menú ⋮ y selecciona «Instalar aplicación» o «Añadir a pantalla de inicio». Si no aparece, actualiza Chrome y vuelve a cargar la página.");
  });
})();
