function manilaNowRfc3339() {
  // Manila is UTC+8. Cloudflare Workers runtime provides current UTC time.
  const now = new Date();
  // Format with +08:00 by shifting UTC time.
  const utcMs = now.getTime();
  const manilaMs = utcMs + 8 * 60 * 60 * 1000;
  const d = new Date(manilaMs);

  const pad = (n) => String(n).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  const mm = pad(d.getUTCMonth() + 1);
  const dd = pad(d.getUTCDate());
  const hh = pad(d.getUTCHours());
  const mi = pad(d.getUTCMinutes());
  const ss = pad(d.getUTCSeconds());

  return `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}+08:00`;
}

export async function onRequestGet() {
  return new Response(JSON.stringify({ ok: true, now_ph: manilaNowRfc3339() }), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
