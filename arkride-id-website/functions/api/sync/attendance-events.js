function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
    },
  });
}

function getBearerToken(request) {
  const h = request.headers.get('authorization') || '';
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) {
    return json({ ok: false, error: 'db_not_configured' }, 500);
  }

  const token = getBearerToken(request);
  if (!token) return json({ ok: false, error: 'missing_bearer_token' }, 401);

  const device = await env.DB.prepare(
    'SELECT device_id, school_id FROM devices WHERE device_token = ?1 LIMIT 1'
  )
    .bind(token)
    .first();

  if (!device) return json({ ok: false, error: 'invalid_device_token' }, 401);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'invalid_json' }, 400);
  }

  const events = Array.isArray(body?.events) ? body.events : [];
  if (events.length === 0) return json({ ok: true, inserted: 0 });

  const received_at = new Date().toISOString();

  let inserted = 0;

  // Insert one-by-one for MVP simplicity. Can be optimized later.
  for (const e of events) {
    const event_id = String(e.event_id || '').trim();
    if (!event_id) continue;

    const school_id = String(e.school_id || device.school_id || '').trim();
    if (!school_id) continue;

    const student_id = String(e.student_id || '').trim();
    const event_date_ph = String(e.event_date_ph || '').trim();
    const event_at_ph = String(e.event_at_ph || '').trim();
    const event_kind = String(e.event_kind || '').trim();
    const event_result = String(e.event_result || '').trim();

    if (!student_id || !event_date_ph || !event_at_ph || !event_kind || !event_result) continue;

    const approved_by_admin_id = e.approved_by_admin_id != null ? String(e.approved_by_admin_id) : null;
    const reason = e.reason != null ? String(e.reason) : null;
    const created_at = e.created_at != null ? String(e.created_at) : null;

    const res = await env.DB.prepare(
      'INSERT OR IGNORE INTO attendance_events (event_id, school_id, student_id, event_date_ph, event_at_ph, event_kind, event_result, approved_by_admin_id, reason, device_id, created_at, received_at) '
      + 'VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)'
    )
      .bind(
        event_id,
        school_id,
        student_id,
        event_date_ph,
        event_at_ph,
        event_kind,
        event_result,
        approved_by_admin_id,
        reason,
        String(device.device_id),
        created_at,
        received_at,
      )
      .run();

    if (res.success && res.meta?.changes === 1) inserted += 1;
  }

  return json({ ok: true, inserted });
}
