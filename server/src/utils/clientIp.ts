import { Request } from 'express';

/**
 * عنوان الـIP الواحد المعتمد في كل الشاشات الإدارية.
 *
 * كان في مصدرين مختلفين: سجل التدقيق بياخد أول قيمة في X-Forwarded-For بعد
 * تجريد بادئة `::ffff:`، والجلسات النشطة (`platform_admin_sessions.ip_address`)
 * بتاخد `req.ip` كما هو — فالرقم نفسه يظهر بصيغتين مختلفتين لنفس الجلسة.
 * دلوقتي الاتنين بيقروا من هنا: نفس المصدر (req.ip بعد trust proxy) ونفس الشكل.
 */

/** IPv4-mapped IPv6 (`::ffff:203.0.113.7`) → `203.0.113.7`، وباقي القيم زي ما هي. */
export function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let value = String(raw).trim();
  if (!value) return null;
  if (value.startsWith('::ffff:') && value.includes('.')) value = value.slice(7);
  // "203.0.113.7:443" أو "[2001:db8::1]:443" — نشيل المنفذ لو جاي مع العنوان
  const withPort = value.match(/^\[([^\]]+)\](?::\d+)?$/);
  if (withPort) value = withPort[1];
  return value || null;
}

/**
 * عنوان العميل للطلب الحالي، أو null لو مش متاح.
 *
 * السلسلة على الإنتاج: العميل → Cloudflare → Render (edge + موازن داخلي).
 * `req.ip` مع `trust proxy = 1` بيقف عند الموازن الداخلي (10.x) — رقم مالوش
 * قيمة في سجل تدقيق. أول قيمة في X-Forwarded-For هي العميل الحقيقي زي ما
 * السلسلة بتقول عنه، وهي اللي السجل كان بيعرضها قبل كده؛ الجلسات كانت بتاخد
 * req.ip فكانوا مختلفين. الاتنين بقوا من هنا فبيتفقوا.
 */
export function clientIp(req?: Request): string | null {
  if (!req) return null;
  const forwarded = req.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (typeof raw === 'string' && raw.length) {
    const first = normalizeIp(raw.split(',')[0]);
    if (first) return first;
  }
  return normalizeIp(req.ip);
}
