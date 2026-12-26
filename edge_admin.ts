// Supabase Edge Function: admin  (superadmin-only)
// Actions: create_client, add_workspace, add_agent, set_status, reset_password, delete_agent, delete_client
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const STATUSES = ["active", "trial", "paused", "suspended"];
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: ures, error: uerr } = await admin.auth.getUser(token);
    if (uerr || !ures?.user) return json({ error: "not authenticated" }, 401);
    const { data: me } = await admin.from("profiles").select("role").eq("id", ures.user.id).single();
    if (!me || me.role !== "superadmin") return json({ error: "forbidden" }, 403);

    const body = await req.json();
    const action = body.action;

    async function makeAgent(client_id, email, full_name, temp_password) {
      const { data: created, error: cerr } = await admin.auth.admin.createUser({
        email, password: temp_password, email_confirm: true,
      });
      if (cerr) return { error: cerr.message };
      const { error: perr } = await admin.from("profiles").update({
        full_name: full_name || null, role: "client", client_id,
        must_change_password: true, email,
      }).eq("id", created.user.id);
      if (perr) return { error: perr.message };
      return { user_id: created.user.id };
    }

    if (action === "create_client") {
      const { name, status, workspace, agent } = body;
      if (!name || !agent?.email || !agent?.temp_password) return json({ error: "missing fields" }, 400);
      const st = STATUSES.includes(status) ? status : "active";
      const { data: cl, error: clErr } = await admin.from("clients")
        .insert({ name, status: st, created_by: ures.user.id }).select("id").single();
      if (clErr) return json({ error: clErr.message }, 400);
      if (workspace?.name) {
        const { error: wErr } = await admin.from("workspaces")
          .insert({ client_id: cl.id, name: workspace.name, website: workspace.website || null, created_by: ures.user.id });
        if (wErr) return json({ error: wErr.message }, 400);
      }
      const r = await makeAgent(cl.id, agent.email, agent.full_name, agent.temp_password);
      if (r.error) return json({ error: r.error }, 400);
      return json({ ok: true, client_id: cl.id, user_id: r.user_id });
    }

    if (action === "add_workspace") {
      const { client_id, name, website } = body;
      if (!client_id || !name) return json({ error: "missing fields" }, 400);
      const { error } = await admin.from("workspaces")
        .insert({ client_id, name, website: website || null, created_by: ures.user.id });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (action === "add_agent") {
      const { client_id, email, full_name, temp_password } = body;
      if (!client_id || !email || !temp_password) return json({ error: "missing fields" }, 400);
      const r = await makeAgent(client_id, email, full_name, temp_password);
      if (r.error) return json({ error: r.error }, 400);
      return json({ ok: true, user_id: r.user_id });
    }

    if (action === "set_status") {
      const { client_id, status } = body;
      if (!client_id || !STATUSES.includes(status)) return json({ error: "invalid status" }, 400);
      const { error } = await admin.from("clients").update({ status }).eq("id", client_id);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (action === "reset_password") {
      const { user_id, temp_password } = body;
      if (!user_id || !temp_password) return json({ error: "missing fields" }, 400);
      const { error } = await admin.auth.admin.updateUserById(user_id, { password: temp_password });
      if (error) return json({ error: error.message }, 400);
      await admin.from("profiles").update({ must_change_password: true }).eq("id", user_id);
      return json({ ok: true });
    }

    if (action === "delete_agent") {
      const { user_id } = body;
      if (!user_id) return json({ error: "missing user_id" }, 400);
      const { error } = await admin.auth.admin.deleteUser(user_id);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (action === "delete_client") {
      const { client_id } = body;
      if (!client_id) return json({ error: "missing client_id" }, 400);
      const { data: agents } = await admin.from("profiles").select("id").eq("client_id", client_id);
      for (const a of (agents || [])) { await admin.auth.admin.deleteUser(a.id); }
      const { error } = await admin.from("clients").delete().eq("id", client_id);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    return json({ error: "unknown action" }, 400);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
