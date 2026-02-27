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

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ ok: false, error: 'db_not_configured' }, 500);
  const ok = await requireMasterSession(env, request);
  if (!ok) return json({ ok: false, error: 'unauthorized' }, 401);

  const url = new URL(request.url);
  const school_id = url.searchParams.get('school_id');

  const sqlBase = 'SELECT student_id, school_id, lrn, surname, first_name, middle_name, suffix, grade_level, section, school_year, emergency_contact_name, emergency_contact_number, emergency_contact_address, photo_data_url, created_at, updated_at FROM students';
  const sql = (school_id && String(school_id).trim())
    ? (sqlBase + ' WHERE school_id = ?1 ORDER BY updated_at DESC')
    : (sqlBase + ' ORDER BY updated_at DESC');

  const stmt = env.DB.prepare(sql);
  const rows = (school_id && String(school_id).trim())
    ? await stmt.bind(String(school_id).trim()).all()
    : await stmt.all();

  return json({ ok: true, students: rows && rows.results ? rows.results : [] });
}
