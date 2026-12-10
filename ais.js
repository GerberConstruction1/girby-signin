// GIRBY AI approvals page (Shared Brain stage 1, 2026-12-10). Lists the AIs that have connected to GIRBY's brain and lets the
// owner approve, change or revoke them. Every action forces a fresh Microsoft sign-in (prompt=login); the database also
// refuses anything without a sign-in from the last 10 minutes, a token that belongs to an AI, or a person who is not the owner.
// Names come from each AI's own registration and are set as text, never as HTML.
(() => {
  // The girby project's publishable key: public by design (it opens nothing in the brain; the brain's own rules decide).
  const SUPABASE_URL = "https://xzzpqmegmpyvhjemldit.supabase.co";
  const PUBLISHABLE_KEY = "sb_publishable_i3wvezSTV2TtZUt3hECCBg_C3rLhfwF";
  const FRESH_SECONDS = 540; // the database allows 600; re-sign in a little early
  const PENDING_KEY = "girby-ais-pending-action";
  const CEILINGS = ["field", "office", "leadership", "owners"];

  const sb = supabase.createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { flowType: "pkce", persistSession: true, detectSessionInUrl: true },
  });
  const $ = (id) => document.getElementById(id);

  function say(text, isErr) {
    const m = $("msg");
    m.textContent = text;
    m.className = "msg" + (isErr ? " err" : "");
  }
  function claims(session) {
    try {
      const p = session.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      return JSON.parse(atob(p.padEnd(Math.ceil(p.length / 4) * 4, "=")));
    } catch { return {}; }
  }
  function signedInSecondsAgo(session) {
    const amr = Array.isArray(claims(session).amr) ? claims(session).amr : [];
    const t = Math.max(0, ...amr.filter((e) => e && e.method === "oauth").map((e) => Number(e.timestamp) || 0));
    return t ? Date.now() / 1000 - t : Infinity;
  }
  function store(v) { try { v ? sessionStorage.setItem(PENDING_KEY, JSON.stringify(v)) : sessionStorage.removeItem(PENDING_KEY); } catch { /* private mode */ } }
  function load() { try { return JSON.parse(sessionStorage.getItem(PENDING_KEY) || "null"); } catch { return null; } }

  async function microsoft() {
    // prompt=login makes Microsoft ask for the password (and MFA) again instead of reusing a remembered sign-in.
    const { error } = await sb.auth.signInWithOAuth({
      provider: "azure",
      options: { scopes: "email", redirectTo: location.origin + location.pathname, queryParams: { prompt: "login" } },
    });
    if (error) say("Microsoft sign-in could not start: " + error.message, true);
  }

  // The redirect host is where the AI's sign-ins are sent: the most reliable sign of who really runs it.
  function hosts(uris) {
    const out = new Set();
    for (const u of String(uris || "").split(/[\s,]+/)) { try { if (u) out.add(new URL(u).host); } catch { /* skip bad entries */ } }
    return out.size ? [...out].join(", ") : "unknown";
  }

  function describe(a) {
    const who = `"${a.name}" (sends sign-ins to ${a.host})`;
    if (a.what === "revoke") return `Revoke ${who}? It stops working at once.`;
    return `Set ${who} to ${a.mode === "write" ? "read and write" : "read only"}, seeing up to ${a.ceiling}?`;
  }

  // Every action: remember it, sign in fresh with Microsoft, then carry it out on return.
  async function act(a) {
    store(a);
    await sb.auth.signOut({ scope: "local" });
    await microsoft();
  }

  async function runPending(session) {
    const a = load();
    if (!a) return;
    store(null);
    if (signedInSecondsAgo(session) > FRESH_SECONDS) { say("That sign-in was not fresh, so nothing changed. Try the button again.", true); return; }
    if (!confirm(describe(a))) { say("Nothing changed."); return; }
    const { data, error } = a.what === "revoke"
      ? await sb.rpc("brain_revoke_ai", { p_ai_id: a.id })
      : await sb.rpc("brain_approve_ai", { p_ai_id: a.id, p_mode: a.mode, p_ceiling: a.ceiling });
    if (error) { say("The brain could not be reached. Nothing changed.", true); return; }
    if (!data || data.ok !== true) { say((data && data.reason) || "The brain refused that.", true); return; }
    say(a.what === "revoke" ? `Revoked "${a.name}".` : `"${a.name}" is now ${data.mode}, up to ${data.ceiling}.`);
  }

  function field(label, value) {
    const d = document.createElement("div");
    const b = document.createElement("b");
    b.textContent = label + ": ";
    d.append(b, document.createTextNode(value ?? "-"));
    return d;
  }
  const when = (t) => (t ? new Date(t).toLocaleString() : "-");

  function render(ais) {
    const list = $("list");
    list.replaceChildren();
    if (!ais.length) { const p = document.createElement("p"); p.className = "sub"; p.textContent = "No AIs yet."; list.append(p); return; }
    for (const x of ais) {
      // Names come from the AI's own registration: shown as text only, never as HTML.
      const name = x.name || "Unnamed AI";
      const card = document.createElement("article");
      card.className = "ai";
      const h = document.createElement("h2");
      h.textContent = name;
      const st = document.createElement("span");
      st.className = "status " + x.status;
      st.textContent = " · " + x.status;
      h.append(st);
      const meta = document.createElement("div");
      meta.className = "meta";
      const host = hosts(x.redirect_uris);
      meta.append(field("Sends sign-ins to", host), field("Registered", when(x.registered_at)),
                  field("Person", x.person), field("First seen", when(x.first_seen)), field("Mode", x.mode),
                  field("Ceiling", x.ceiling), field("Approved", when(x.approved_at)), field("Revoked", when(x.revoked_at)));
      const cid = document.createElement("div");
      cid.className = "cid";
      cid.textContent = "client " + x.client_id;
      const actions = document.createElement("div");
      actions.className = "actions";
      const ceil = document.createElement("select");
      ceil.setAttribute("aria-label", "Ceiling for " + name);
      for (const c of CEILINGS) { const o = document.createElement("option"); o.value = c; o.textContent = "up to " + c; if (c === x.ceiling) o.selected = true; ceil.append(o); }
      const btn = (label, cls, fn) => { const b = document.createElement("button"); b.textContent = label; if (cls) b.className = cls; b.onclick = fn; return b; };
      const base = { id: x.id, name, host };
      if (x.status === "pending") {
        actions.append(btn("Approve (read only)", "primary", () => act({ ...base, what: "approve", mode: "read", ceiling: ceil.value })), ceil);
      } else {
        if (x.mode !== "write") actions.append(btn("Raise to write", "", () => act({ ...base, what: "approve", mode: "write", ceiling: x.ceiling })));
        else actions.append(btn("Lower to read only", "", () => act({ ...base, what: "approve", mode: "read", ceiling: x.ceiling })));
        actions.append(ceil, btn("Change ceiling", "", () => act({ ...base, what: "approve", mode: x.mode, ceiling: ceil.value })));
      }
      if (x.status !== "revoked") actions.append(btn("Revoke", "danger", () => act({ ...base, what: "revoke" })));
      card.append(h, meta, cid, actions);
      list.append(card);
    }
  }

  async function refresh() {
    const { data, error } = await sb.rpc("brain_list_ais");
    if (error) { say("The brain could not be reached.", true); return; }
    if (!data || data.ok !== true) { say((data && data.reason) || "The brain refused that.", true); $("list").replaceChildren(); return; }
    render(data.ais || []);
  }

  async function show() {
    const { data: { session } } = await sb.auth.getSession();
    const inn = !!session;
    $("signin").classList.toggle("hidden", inn);
    $("refresh").classList.toggle("hidden", !inn);
    $("signout").classList.toggle("hidden", !inn);
    $("who").textContent = inn ? "Signed in as " + (session.user.email || "you") : "";
    if (!inn) { $("list").replaceChildren(); if (load()) say("Sign-in did not finish, so nothing changed.", true); store(null); return; }
    await runPending(session);
    await refresh();
  }

  $("signin").onclick = microsoft;
  $("refresh").onclick = refresh;
  $("signout").onclick = async () => { store(null); await sb.auth.signOut({ scope: "local" }); show(); };
  show();
})();
