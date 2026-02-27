function json(data, status = 200, extraHeaders) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...(extraHeaders || {}),
    },
  });
}

function getEnvCreds(env) {
  const username = env.MASTER_ADMIN_USERNAME ? String(env.MASTER_ADMIN_USERNAME).trim() : '';
  const password = env.MASTER_ADMIN_PASSWORD ? String(env.MASTER_ADMIN_PASSWORD).trim() : '';
  return { username, password };
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) {
    return json({ ok: false, error: 'db_not_configured' }, 500);
  }

  const { username: wantUser, password: wantPass } = getEnvCreds(env);
  if (!wantUser || !wantPass) {
    return json({ ok: false, error: 'master_admin_not_configured' }, 500);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'invalid_json' }, 400);
  }

  const u = String(body.username || '').trim();
  const p = String(body.password || '').trim();

  if (!u || !p) {
    return json({ ok: false, error: 'missing_credentials' }, 400);
  }

  if (u !== wantUser || p !== wantPass) {
    return json({ ok: false, error: 'invalid_credentials' }, 401);
  }

  const token = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  await env.DB.prepare(
    'INSERT INTO master_sessions (session_token, created_at, expires_at) VALUES (?1, ?2, ?3)'
  )
    .bind(token, createdAt, expiresAt)
    .run();

  const isHttps = (() => {
    try {
      return new URL(request.url).protocol === 'https:';
    } catch {
      return false;
    }
  })();

  const cookie = [
    `arkride_master=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    ...(isHttps ? ['Secure'] : []),
  ].join('; ');

  return json({ ok: true }, 200, { 'set-cookie': cookie });
}
