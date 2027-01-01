// Вход по приглашению: код открывает доступ один раз, пароль человек придумывает сам.
import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const key = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}").default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const sb = createClient(Deno.env.get("SUPABASE_URL")!, key, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info" };
const say = (status: number, body: unknown) => Response.json(body, { status, headers: cors });
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const { code, login, password } = await req.json().catch(() => ({}));
  if (typeof code !== "string" || typeof login !== "string" || typeof password !== "string") return say(400, { error: "bad" });
  if (!/^[^\s@]{1,80}@[^\s@]{1,80}\.[a-z]{2,20}$/.test(login)) return say(400, { error: "login" });
  if (password.length < 8 || password.length > 72) return say(400, { error: "password" });

  const hash = await sha(code.toUpperCase().replace(/[^A-Z0-9]/g, "")), now = new Date().toISOString();
  const { data: inv, error } = await sb.from("invites").update({ used_at: now }).eq("hash", hash).is("used_at", null).gt("expires_at", now).select("id, garden, name, role").maybeSingle();
  if (error) { console.error(error); return say(500, { error: "server" }); }
  if (!inv) return say(403, { error: "code" });
  const back = async (status: number, e: string) => { await sb.from("invites").update({ used_at: null }).eq("id", inv.id); return say(status, { error: e }); };

  // Логин уже есть: код меняет пароль, только если выдан этому же сотруднику (то же имя и права) этого же сада
  const { data: seen, error: e0 } = await sb.from("members").select("uid, garden, name, role").eq("login", login);
  if (e0) { console.error(e0); return back(500, "server"); }
  let uid = seen!.length && seen!.every((m) => m.garden === inv.garden && m.name === inv.name && m.role === inv.role) ? seen![0].uid as string : null;
  if (seen!.length && !uid) return back(409, "exists");
  if (uid) {
    const { error: e } = await sb.auth.admin.updateUserById(uid, { password });
    if (e) return back(400, e.code === "weak_password" ? "password" : "server");
  } else {
    const { data: made, error: e } = await sb.auth.admin.createUser({ email: login, password, email_confirm: true });
    if (e) { console.error(e.code); return back(400, e.code === "email_exists" ? "exists" : e.code === "weak_password" ? "password" : "server"); }
    uid = made.user.id;
  }
  const { error: e2 } = await sb.from("members").upsert({ garden: inv.garden, uid, name: inv.name, role: inv.role, login });
  if (e2) { console.error(e2); if (!seen!.length) await sb.auth.admin.deleteUser(uid); return back(500, "server"); }
  return say(200, { ok: true });
});
