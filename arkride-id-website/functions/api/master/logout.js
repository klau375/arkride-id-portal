function json(data, status = 200, extraHeaders) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...(extraHeaders || {}),
    },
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

export async function onRequestPost({ request, env }) {
  if (!env.DB) {
    return json({ ok: false, error: 'db_not_configured' }, 500);
  }

  const token = getCookie(request, 'arkride_master');
  if (token) {
    await env.DB.prepare('DELETE FROM master_sessions WHERE session_token = ?1')
      .bind(token)
      .run();
  }

  const isHttps = (() => {
    try {
      return new URL(request.url).protocol === 'https:';
    } catch {
      return false;
    }
  })();

  const cookie = [
    'arkride_master=',
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    ...(isHttps ? ['Secure'] : []),
    'Max-Age=0',
  ].join('; ');

  return json({ ok: true }, 200, { 'set-cookie': cookie });
}
