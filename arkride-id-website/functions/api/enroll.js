function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
    },
  });
}

function randomToken() {
  // Simple token for MVP. You can upgrade to stronger tokens later.
  return crypto.randomUUID();
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) {
    return json({ ok: false, error: 'db_not_configured' }, 500);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'invalid_json' }, 400);
  }

  const school_id = String(body.school_id || '').trim();
  const school_name = body.school_name != null ? String(body.school_name).trim() : '';
  const device_id = String(body.device_id || '').trim();

  if (!school_id) return json({ ok: false, error: 'school_id_required' }, 400);
  if (!device_id) return json({ ok: false, error: 'device_id_required' }, 400);

  const now = new Date().toISOString();

  // Load existing school
  const existingSchool = await env.DB.prepare(
    'SELECT school_id, school_name, region, division, district FROM schools WHERE school_id = ?1 LIMIT 1'
  )
    .bind(school_id)
    .first();

  if (!existingSchool) {
    if (!school_name) {
      return json({ ok: false, error: 'school_name_required_for_first_enroll' }, 400);
    }

    await env.DB.prepare(
      'INSERT INTO schools (school_id, school_name, region, division, district, created_at, updated_at) VALUES (?1, ?2, NULL, NULL, NULL, ?3, ?4)'
    )
      .bind(school_id, school_name, now, now)
      .run();
  } else {
    // Safety check: if a name is provided and doesn't match, reject.
    if (school_name && String(existingSchool.school_name).toLowerCase() !== school_name.toLowerCase()) {
      return json({ ok: false, error: 'school_id_name_mismatch' }, 409);
    }
  }

  // Upsert device and token
  const existingDevice = await env.DB.prepare(
    'SELECT device_token FROM devices WHERE device_id = ?1 LIMIT 1'
  )
    .bind(device_id)
    .first();

  let device_token = existingDevice?.device_token;
  if (!device_token) device_token = randomToken();

  await env.DB.prepare(
    'INSERT INTO devices (device_id, school_id, device_token, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5) '
      + 'ON CONFLICT(device_id) DO UPDATE SET school_id = excluded.school_id, device_token = excluded.device_token, updated_at = excluded.updated_at'
  )
    .bind(device_id, school_id, device_token, now, now)
    .run();

  const school = await env.DB.prepare(
    'SELECT school_name, region, division, district FROM schools WHERE school_id = ?1 LIMIT 1'
  )
    .bind(school_id)
    .first();

  return json({
    ok: true,
    school_name: school?.school_name || school_name || 'Unknown School',
    region: school?.region || null,
    division: school?.division || null,
    district: school?.district || null,
    device_token,
  });
}
