// Compare a short sun-position function with astronomy-engine 2.1.19.
import { createRequire } from 'node:module'
const A = createRequire(import.meta.url)(process.argv[2])
const R = Math.PI / 180
// Low-precision solar coordinates (mean longitude, mean anomaly, equation of center), J2000 days.
export function sun(lat, lon, ms) {          // radians, radians east, Unix ms -> { azimuth from north clockwise, altitude }
  const T = (ms / 86400000 + 2440587.5 - 2451545) / 36525
  const L = (280.46646 + T * (36000.76983 + T * 0.0003032)) * R
  const M = (357.52911 + T * (35999.05029 - T * 0.0001537)) * R
  const C = ((1.914602 - T * 0.004817) * Math.sin(M) + (0.019993 - 0.000101 * T) * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M)) * R
  const w = (125.04 - 1934.136 * T) * R
  const lam = L + C - 0.00569 * R - 0.00478 * R * Math.sin(w)
  const eps = (23.439291 - 0.0130042 * T + 0.00256 * Math.cos(w)) * R
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)), dec = Math.asin(Math.sin(eps) * Math.sin(lam))
  const gmst = (280.46061837 + 360.98564736629 * (T * 36525)) * R
  const H = gmst + lon - ra
  const altitude = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H))
  const azimuth = Math.atan2(-Math.cos(dec) * Math.sin(H), Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(H))
  return { azimuth, altitude }
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
let max = 0, n = 0, worst
for (let i = 0; i < 100000; i++) {
  const lat = (rnd() * 180 - 90) * R, lon = (rnd() * 360 - 180) * R
  const ms = Date.UTC(1950, 0, 1) + rnd() * (Date.UTC(2100, 0, 1) - Date.UTC(1950, 0, 1))
  const s = sun(lat, lon, ms)
  const d = new Date(ms), o = new A.Observer(lat / R, lon / R, 0)
  const e = A.Equator(A.Body.Sun, d, o, true, true), h = A.Horizon(d, o, e.ra, e.dec, null)
  const v = (az, al) => [Math.cos(al) * Math.sin(az), Math.cos(al) * Math.cos(az), Math.sin(al)]
  const a = v(s.azimuth, s.altitude), b = v(h.azimuth * R, h.altitude * R)
  const ang = Math.asin(Math.min(1, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2)) * 2 / R
  if (ang > max) { max = ang; worst = d.toISOString() } n++
}
console.log('places and times', n, 'largest angle between directions, degrees', max.toFixed(4), worst)
const t0 = performance.now(); let k = 0; for (let i = 0; i < 1e5; i++) k += sun(0.85, 0.04, 1.8e12 + i * 6e5).altitude
console.log('ms per call', ((performance.now() - t0) / 1e5).toFixed(5))
// clock time at the site through Intl
function toUtc(date, time, zone) {
  const guess = Date.parse(`${date}T${time}:00Z`)
  const f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
  const off = (ms) => { const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms }
  let u = guess - off(guess); u = guess - off(u); return u
}
for (const [d, t, z] of [['2026-06-21', '10:00', 'Europe/Paris'], ['2026-12-21', '10:00', 'Europe/Paris'], ['2026-06-21', '10:00', 'America/New_York'], ['2026-06-21', '10:00', 'Asia/Kolkata'], ['2026-03-29', '02:30', 'Europe/Paris']]) console.log(d, t, z, new Date(toUtc(d, t, z)).toISOString())
const p = sun(48.8566 * R, 2.3522 * R, toUtc('2026-06-21', '10:00', 'Europe/Paris')); console.log('Paris 21 June 10:00', (p.azimuth / R).toFixed(2), (p.altitude / R).toFixed(2))
