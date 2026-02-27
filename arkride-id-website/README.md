# Arkride ID Website (Cloudflare Pages + D1) — MVP

This folder is a separate deployable website for the Arkride ID System.

## Recommended domain
- Use a subdomain so it doesn't conflict with Arkride Ultima:
  - `id.ark-ride.com` for this portal + APIs
  - Keep `ark-ride.com` for Arkride Ultima

Cloudflare will provide HTTPS automatically.

## What this MVP includes
- `POST /api/enroll`
  - Used by the desktop app Setup page
  - Validates `school_id` and registers a `device_id`
  - Returns a `device_token`
- `POST /api/sync/attendance-events`
  - Accepts attendance event batches
  - Requires `Authorization: Bearer <device_token>`
- `GET /api/time`
- `GET /api/health`

## Cloudflare setup steps
1. Create a **D1 database** (e.g. `arkride_id_db`).
2. Run `schema.sql` on it.
3. Create a **Cloudflare Pages** project and set:
   - Build command: (none)
   - Output directory: `public`
4. Bind the D1 database to Pages Functions as `DB`.
5. Deploy.

## Desktop app setup
In the desktop app (`/setup`), set Server URL to:
- `https://id.ark-ride.com`

The app will call:
- `https://id.ark-ride.com/api/enroll`

## Notes
- This is MVP-level auth. For production you will likely want stronger enrollment rules.
