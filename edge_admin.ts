// Supabase Edge Function: admin  (superadmin-only)
// Model: workspace = client account. A "person" is an auth user whose profile
// has that workspace_id + role 'client'. Brands/connections scope by workspace_id.
//
// Actions: create_client, add_agent, reset_password, set_status,
//          delete_agent, delete_client, magic_link
//
// Temp passwords are generated server-side (never supplied by the caller) and
// returned once so the superadmin can hand them over; the person is forced to
// change it on first login (must_change_password).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const STATUSES = ["active", "trial", "paused", "suspended"];
function json(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
function tempPassword() {
  // Reasonably strong, easy to copy once. Person changes it on first login.
  return "Wp-" + crypto.randomUUID().replace(/-/g, "").slice(0, 10) + "!9";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: ures, error: uerr } = await admin.auth.getUser(token);
    if (uerr || !ures?.user) return json({ error: "not authenticated" }, 401);
    const { data: me } = await admin.from("profiles").select("role").eq("id", ures.user.id).single();
    if (!me || me.role !== "superadmin") return json({ error: "forbidden" }, 403);

    const body = await req.json();
    const action = body.action;

    // Create an auth user and attach their (trigger-created) profile to a workspace.
    async function makeAgent(workspace_id: string, email: string, full_name?: string) {
      const temp_password = tempPassword();
      const { data: created, error: cerr } = await admin.auth.admin.createUser({
        email, password: temp_password, email_confirm: true,
      });
      if (cerr) return { error: cerr.message };
      // handle_new_user() already inserted a profile (role 'client', no workspace); set it up.
      const { error: perr } = await admin.from("profiles").update({
        full_name: full_name || null, role: "client", workspace_id,
        must_change_password: true, email,
      }).eq("id", created.user.id);
      if (perr) return { error: perr.message };
      return { user_id: created.user.id, temp_password };
    }

    if (action === "create_client") {
      const { name, website, status, agent } = body;
      if (!name || !agent?.email) return json({ error: "missing fields" }, 400);
      const st = STATUSES.includes(status) ? status : "active";
      const { data: ws, error: wErr } = await admin.from("workspaces")
        .insert({ name, website: website || null, status: st, created_by: ures.user.id })
        .select("id").single();
      if (wErr) return json({ error: wErr.message }, 400);
      const r = await makeAgent(ws.id, agent.email, agent.full_name);
      if (r.error) { await admin.from("workspaces").delete().eq("id", ws.id); return json({ error: r.error }, 400); }
      return json({ ok: true, workspace_id: ws.id, user_id: r.user_id, temp_password: r.temp_password });
    }

    if (action === "add_agent") {
      const { workspace_id, email, full_name } = body;
      if (!workspace_id || !email) return json({ error: "missing fields" }, 400);
      const r = await makeAgent(workspace_id, email, full_name);
      if (r.error) return json({ error: r.error }, 400);
      return json({ ok: true, user_id: r.user_id, temp_password: r.temp_password });
    }

    if (action === "reset_password") {
      const { user_id } = body;
      if (!user_id) return json({ error: "missing fields" }, 400);
      const temp_password = tempPassword();
      const { error } = await admin.auth.admin.updateUserById(user_id, { password: temp_password });
      if (error) return json({ error: error.message }, 400);
      await admin.from("profiles").update({ must_change_password: true }).eq("id", user_id);
      return json({ ok: true, temp_password });
    }

    if (action === "set_status") {
      const { workspace_id, status } = body;
      if (!workspace_id || !STATUSES.includes(status)) return json({ error: "invalid status" }, 400);
      const { error } = await admin.from("workspaces").update({ status }).eq("id", workspace_id);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (action === "delete_agent") {
      const { user_id } = body;
      if (!user_id) return json({ error: "missing fields" }, 400);
      // Guard: never delete a superadmin via this path.
      const { data: p } = await admin.from("profiles").select("role").eq("id", user_id).single();
      if (p?.role === "superadmin") return json({ error: "cannot remove a superadmin" }, 400);
      const { error } = await admin.auth.admin.deleteUser(user_id); // profile cascades (FK on delete cascade)
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (action === "delete_client") {
      const { workspace_id } = body;
      if (!workspace_id) return json({ error: "missing fields" }, 400);
      const { data: mem } = await admin.from("profiles").select("id,role").eq("workspace_id", workspace_id);
      for (const m of (mem || [])) { if (m.role !== "superadmin") await admin.auth.admin.deleteUser(m.id); }
      const { error } = await admin.from("workspaces").delete().eq("id", workspace_id); // brands/connections cascade
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    // One-time login link - for a person's first sign-in or for the superadmin to test a client view.
    if (action === "magic_link") {
      const { email } = body;
      if (!email) return json({ error: "missing fields" }, 400);
      const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true, link: data?.properties?.action_link || null });
    }

    return json({ error: "unknown action" }, 400);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
