// Synthetic data dir for load tests: N users, each with CH channels picked from a pool. Plaintext tokens (app encrypts at startup).
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { createHmac, randomBytes } from "node:crypto";
import path from "node:path";
const [dir, N = "200", CH = "40", POOL = "400"] = process.argv.slice(2);
rmSync(dir, { recursive: true, force: true });
mkdirSync(path.join(dir, "users"), { recursive: true, mode: 0o700 });
const secret = randomBytes(32);
writeFileSync(path.join(dir, ".session-secret"), secret.toString("hex"), { mode: 0o600 });
const chan = (i) => "UC" + ("bench" + String(i).padStart(5, "0")).padEnd(22, "x");
const cookies = [];
for (let u = 0; u < +N; u++) {
  const sub = "1000" + String(u).padStart(8, "0");
  const sel = Array.from({ length: +CH }, (_, k) => chan((u * 7 + k * 13) % +POOL));
  const data = {
    email: `u${u}@example.com`,
    tokens: { accessToken: "fake", refreshToken: "fake", expiresAt: Date.now() + 365 * 86400e3, scope: "https://www.googleapis.com/auth/youtube.readonly" },
    channels: { fetchedAt: Date.now(), items: sel.map((id, i) => ({ id, title: `Channel ${i}`, thumbnail: "https://yt3.ggpht.com/x" })) },
    profile: { picture: "https://yt3.ggpht.com/me", fetchedAt: Date.now() },
    extraChannels: [], selected: sel, settings: { hideShorts: true, playMode: "embed" }, searchHistory: [],
  };
  writeFileSync(path.join(dir, "users", sub + ".json"), JSON.stringify(data), { mode: 0o600 });
  const payload = Buffer.from(JSON.stringify({ sub, email: data.email, exp: Date.now() + 86400e3 * 30 })).toString("base64url");
  cookies.push(`${payload}.${createHmac("sha256", secret).update(payload).digest("base64url")}`);
}
writeFileSync(path.join(dir, "cookies.json"), JSON.stringify(cookies));
console.log(`users=${N} channels/user=${CH} pool=${POOL}`);
