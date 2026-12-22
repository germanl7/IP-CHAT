import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(resolve(root, "index.html"), "utf8");
const manifestText = readFileSync(resolve(root, "manifest.webmanifest"), "utf8");
const failures = [];
const appText = readFileSync(resolve(root, "app.js"), "utf8");
const requiredUiIds = ["messageDeleteModal", "cancelMessageDelete", "confirmMessageDelete"];
for (const id of requiredUiIds) {
  if (!html.includes('id="' + id + '"') && !html.includes("id='" + id + "'")) {
    failures.push("Falta el control HTML requerido: " + id);
  }
}
const requiredDeleteFlows = [
  "ipchat_hidden_messages",
  "performOwnMessageDelete",
  "messageDeleteScope"
];
for (const token of requiredDeleteFlows) {
  if (!appText.includes(token)) failures.push("Falta el flujo de borrado esperado: " + token);
}
const migrationPath = resolve(root, "supabase/migrations/20261222044158_ipchat_hide_messages_for_self.sql");
if (!existsSync(migrationPath)) failures.push("Falta la migración versionada de ocultamiento de mensajes.");

const ids = [...html.matchAll(/\bid=["\x27]([^"\x27]+)["\x27]/g)].map(match => match[1]);
const seen = new Set();
for (const id of ids) {
  if (seen.has(id)) failures.push("ID HTML duplicado: " + id);
  seen.add(id);
}

for (const match of html.matchAll(/(?:src|href)=["\x27]([^"\x27]+)["\x27]/g)) {
  const value = match[1];
  if (/^(?:https?:|data:|mailto:|tel:|#|javascript:)/i.test(value)) continue;
  const clean = value.split(/[?#]/, 1)[0];
  if (!clean) continue;
  const path = resolve(root, clean);
  if (!path.startsWith(root + "/") || !existsSync(path)) failures.push("Recurso local ausente o fuera del repositorio: " + value);
}

try {
  const manifest = JSON.parse(manifestText);
  if (!manifest.name || !manifest.short_name) failures.push("El manifiesto debe incluir name y short_name.");
  if (!manifest.start_url || !manifest.scope) failures.push("El manifiesto debe definir start_url y scope.");
  if (!Array.isArray(manifest.icons) || manifest.icons.length === 0) failures.push("El manifiesto no contiene iconos.");
  for (const icon of manifest.icons ?? []) {
    if (!icon.src) { failures.push("Hay un icono sin src en el manifiesto."); continue; }
    const path = resolve(root, icon.src.replace(/^\.\//, ""));
    if (!path.startsWith(root + "/") || !existsSync(path)) failures.push("Icono del manifiesto ausente: " + icon.src);
  }
} catch (error) {
  failures.push("manifest.webmanifest no contiene JSON válido: " + error.message);
}

if (failures.length) {
  console.error("Validación estructural fallida:");
  for (const failure of failures) console.error("- " + failure);
  process.exit(1);
}
console.log("Validación estructural correcta: IDs únicos, recursos locales presentes y manifiesto PWA válido.");
