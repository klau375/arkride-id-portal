// Arkride ID System API (Cloudflare Worker) — dashboard-only deployment
// Create a Worker in Cloudflare dashboard, paste this code.
// Bind D1 as "DB".
// Route this Worker to: https://id-api.ark-ride.com/*  (recommended)
// Desktop app server URL should then be: https://id-api.ark-ride.com

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname || "/";

    const origin = request.headers.get("Origin") || "";
    const allowOrigin = (() => {
      try {
        const h = new URL(origin).hostname;
        if (/\.?(ark-ride\.com)$/i.test(h)) return origin;
      } catch {}
      return "https://id.ark-ride.com";
    })();

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": allowOrigin,
          "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type,Authorization",
          "Access-Control-Allow-Credentials": "true",
          "Access-Control-Max-Age": "86400",
        },
      });
    }

    function json(data, status = 200) {
      return new Response(JSON.stringify(data), {
        status,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Access-Control-Allow-Origin": allowOrigin,
          "Access-Control-Allow-Credentials": "true",
        },
      });
    }

    function getBearerToken(req) {
      const h = req.headers.get("authorization") || "";
      const m = h.match(/^Bearer\s+(.+)$/i);
      return m ? m[1].trim() : null;
    }

    function manilaNowRfc3339() {
      const now = new Date();
      const utcMs = now.getTime();
      const manilaMs = utcMs + 8 * 60 * 60 * 1000;
      const d = new Date(manilaMs);
      const pad = (n) => String(n).padStart(2, "0");
      const yyyy = d.getUTCFullYear();
      const mm = pad(d.getUTCMonth() + 1);
      const dd = pad(d.getUTCDate());
      const hh = pad(d.getUTCHours());
      const mi = pad(d.getUTCMinutes());
      const ss = pad(d.getUTCSeconds());
      return `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}+08:00`;
    }

    function randomToken() {
      return crypto.randomUUID();
    }

    // Health
    if (path === "/" && request.method === "GET") {
      return new Response(
        "Arkride ID API is running. See /api/health",
        { headers: { "content-type": "text/plain; charset=utf-8" } }
      );
    }

    if (path === "/api/health" && request.method === "GET") {
      return json({ ok: true });
    }

    if (path === "/api/time" && request.method === "GET") {
      return json({ ok: true, now_ph: manilaNowRfc3339() });
    }

    if (!env.DB) {
      if (path.startsWith("/api/")) return json({ ok: false, error: "db_not_configured" }, 500);
    }

    // POST /api/enroll
    if (path === "/api/enroll" && request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ ok: false, error: "invalid_json" }, 400);
      }

      const school_id = String(body.school_id || "").trim();
      const school_name = body.school_name != null ? String(body.school_name).trim() : "";
      const device_id = String(body.device_id || "").trim();

      if (!school_id) return json({ ok: false, error: "school_id_required" }, 400);
      if (!device_id) return json({ ok: false, error: "device_id_required" }, 400);

      const now = new Date().toISOString();

      const existingSchool = await env.DB.prepare(
        "SELECT school_id, school_name, region, division, district FROM schools WHERE school_id=?1 LIMIT 1"
      )
        .bind(school_id)
        .first();

      if (!existingSchool) {
        if (!school_name) {
          return json({ ok: false, error: "school_name_required_for_first_enroll" }, 400);
        }

        await env.DB.prepare(
          "INSERT INTO schools (school_id, school_name, region, division, district, created_at, updated_at) VALUES (?1, ?2, NULL, NULL, NULL, ?3, ?4)"
        )
          .bind(school_id, school_name, now, now)
          .run();
      } else {
        if (school_name && String(existingSchool.school_name).toLowerCase() !== school_name.toLowerCase()) {
          return json({ ok: false, error: "school_id_name_mismatch" }, 409);
        }
      }

      const existingDevice = await env.DB.prepare(
        "SELECT device_token FROM devices WHERE device_id=?1 LIMIT 1"
      )
        .bind(device_id)
        .first();

      let device_token = existingDevice?.device_token;
      if (!device_token) device_token = randomToken();

      await env.DB.prepare(
        "INSERT INTO devices (device_id, school_id, device_token, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5) " +
          "ON CONFLICT(device_id) DO UPDATE SET school_id=excluded.school_id, device_token=excluded.device_token, updated_at=excluded.updated_at"
      )
        .bind(device_id, school_id, device_token, now, now)
        .run();

      const school = await env.DB.prepare(
        "SELECT school_name, region, division, district FROM schools WHERE school_id=?1 LIMIT 1"
      )
        .bind(school_id)
        .first();

      return json({
        ok: true,
        school_name: school?.school_name || school_name || "Unknown School",
        region: school?.region || null,
        division: school?.division || null,
        district: school?.district || null,
        device_token,
      });
    }

    // POST /api/sync/attendance-events
    if (path === "/api/sync/attendance-events" && request.method === "POST") {
      const token = getBearerToken(request);
      if (!token) return json({ ok: false, error: "missing_bearer_token" }, 401);

      const device = await env.DB.prepare(
        "SELECT device_id, school_id FROM devices WHERE device_token=?1 LIMIT 1"
      )
        .bind(token)
        .first();

      if (!device) return json({ ok: false, error: "invalid_device_token" }, 401);

      let body;
      try {
        body = await request.json();
      } catch {
        return json({ ok: false, error: "invalid_json" }, 400);
      }

      const events = Array.isArray(body?.events) ? body.events : [];
      if (events.length === 0) return json({ ok: true, inserted: 0 });

      const received_at = new Date().toISOString();
      let inserted = 0;

      for (const e of events) {
        const event_id = String(e.event_id || "").trim();
        if (!event_id) continue;

        const school_id = String(e.school_id || device.school_id || "").trim();
        if (!school_id) continue;

        const student_id = String(e.student_id || "").trim();
        const event_date_ph = String(e.event_date_ph || "").trim();
        const event_at_ph = String(e.event_at_ph || "").trim();
        const event_kind = String(e.event_kind || "").trim();
        const event_result = String(e.event_result || "").trim();

        if (!student_id || !event_date_ph || !event_at_ph || !event_kind || !event_result) continue;

        const approved_by_admin_id = e.approved_by_admin_id != null ? String(e.approved_by_admin_id) : null;
        const reason = e.reason != null ? String(e.reason) : null;
        const created_at = e.created_at != null ? String(e.created_at) : null;

        const res = await env.DB.prepare(
          "INSERT OR IGNORE INTO attendance_events (event_id, school_id, student_id, event_date_ph, event_at_ph, event_kind, event_result, approved_by_admin_id, reason, device_id, created_at, received_at) " +
            "VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)"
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
            received_at
          )
          .run();

        if (res.success && res.meta?.changes === 1) inserted += 1;
      }

      return json({ ok: true, inserted });
    }

    return new Response("Not Found", { status: 404 });
  },
};
