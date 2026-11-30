// Explains Cloudflare auth problems in plain words. Prints no secrets.
const token = process.env.CLOUDFLARE_API_TOKEN;
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const call = async (path) => {
  let res;
  try {
    res = await fetch("https://api.cloudflare.com/client/v4" + path, { headers: { authorization: `Bearer ${token}` } });
  } catch {
    return { ok: false, status: 0, body: {} };
  }
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok && body.success, status: res.status, body };
};
let failed = false;
const say = (ok, text) => { console.log((ok ? "✅ " : "❌ ") + text); if (!ok) failed = true; };

if (!/^[0-9a-f]{32}$/i.test(account ?? "")) {
  say(false, "CLOUDFLARE_ACCOUNT_ID выглядит неправильно: нужно ровно 32 символа (буквы a–f и цифры), без пробелов и переносов строк.");
}
const verify = await call("/user/tokens/verify");
say(verify.ok, verify.ok ? "Токен действителен." : "Токен не принят Cloudflare (скопирован не целиком или удалён). Создайте новый и обновите секрет CLOUDFLARE_API_TOKEN.");
const accounts = await call("/accounts?per_page=50");
if (accounts.ok) {
  const ids = accounts.body.result.map((a) => a.id);
  say(ids.includes(account), ids.includes(account)
    ? "ID аккаунта совпадает с аккаунтом токена."
    : `ID аккаунта не найден среди аккаунтов токена. Токену доступно аккаунтов: ${ids.length}. Проверьте CLOUDFLARE_ACCOUNT_ID.`);
} else {
  console.log("ℹ️ Список аккаунтов токену недоступен (это нормально, если не выдано право Account Settings → Read).");
}
const d1 = await call(`/accounts/${account}/d1/database`);
if (d1.ok) say(true, "Право на D1 есть.");
else if (process.env.D1_DATABASE_ID) console.log("ℹ️ У токена нет права D1, но база задана переменной D1_DATABASE_ID — это нормально.");
else say(false, "У токена нет права D1 → Edit, и переменная D1_DATABASE_ID не задана. Либо добавьте право D1, либо создайте базу вручную в панели Cloudflare и сохраните её ID в GitHub Variables как D1_DATABASE_ID.");
const scripts = await call(`/accounts/${account}/workers/scripts`);
say(scripts.ok, scripts.ok ? "Право на Workers Scripts есть." : "У токена нет права Workers Scripts → Edit.");
if (failed) {
  console.error("\nИсправьте отмеченное ❌: dash.cloudflare.com/profile/api-tokens → ваш токен → Edit. Нужны права: Account → Workers Scripts → Edit, Account → D1 → Edit, и ресурс аккаунта «Include → All accounts».");
  process.exit(1);
}
