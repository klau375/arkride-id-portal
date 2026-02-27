function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

function getCookie(request, name) {
  const cookie = request.headers.get('Cookie') || '';
  const parts = cookie.split(';').map(v => v.trim()).filter(v => v);
  for (const p of parts) {
    const eq = p.indexOf('=');
    if (eq < 0) continue;
    const k = p.slice(0, eq).trim();
    const v = p.slice(eq + 1).trim();
    if (k === name) return decodeURIComponent(v);
  }
  return null;
}

async function requireMasterSession(env, request) {
  const token = getCookie(request, 'arkride_master');
  if (!token) return false;
  const row = await env.DB.prepare(
    'SELECT expires_at FROM master_sessions WHERE session_token = ?1 LIMIT 1'
  )
    .bind(token)
    .first();
  if (!row || !row.expires_at) return false;
  const exp = new Date(String(row.expires_at));
  if (Number.isNaN(exp.getTime())) return false;
  if (exp.getTime() < Date.now()) return false;
  return true;
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ ok: false, error: 'db_not_configured' }, 500);
  const ok = await requireMasterSession(env, request);
  if (!ok) return json({ ok: false, error: 'unauthorized' }, 401);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'invalid_json' }, 400);
  }

  const template_id = body.template_id != null ? String(body.template_id).trim() : '';
  const school_id = body.school_id != null ? String(body.school_id).trim() : null;
  const name = String(body.name || '').trim();
  const template_json = body.template_json != null ? String(body.template_json) : '';

  if (!name) return json({ ok: false, error: 'name_required' }, 400);
  if (!template_json) return json({ ok: false, error: 'template_json_required' }, 400);

  const now = new Date().toISOString();
  const id = template_id || crypto.randomUUID();

  await env.DB.prepare(
    'INSERT INTO id_templates (template_id, school_id, name, template_json, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) '
    + 'ON CONFLICT(template_id) DO UPDATE SET school_id = excluded.school_id, name = excluded.name, template_json = excluded.template_json, updated_at = excluded.updated_at'
  )
    .bind(id, school_id, name, template_json, now, now)
    .run();

  return json({ ok: true, template_id: id });
}
