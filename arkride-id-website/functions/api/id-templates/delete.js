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

  const template_id = String(body.template_id || '').trim();
  if (!template_id) return json({ ok: false, error: 'template_id_required' }, 400);

  await env.DB.prepare('DELETE FROM id_templates WHERE template_id = ?1')
    .bind(template_id)
    .run();

  return json({ ok: true });
}
