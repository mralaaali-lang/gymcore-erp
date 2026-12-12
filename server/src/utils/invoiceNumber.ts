import type { PoolClient } from 'pg';

/**
 * رقم الفاتورة التالي بصيغة GC-YYYYMM-NNNN.
 *
 * التسلسل يُحسب من أعلى رقم موجود في نفس الشهر، لا من `count(*)`:
 * لو اتحذفت فاتورة من وسط الشهر، `count + 1` يرجّع رقم مستخدم بالفعل
 * والـUNIQUE على invoice_number يرمي 500 للمستخدم. هنا بياخد الرقم اللي
 * بعد الأعلى مباشرة، فالفراغات بتفضل فراغات.
 */
export async function nextInvoiceNumber(client: PoolClient): Promise<string> {
  const month = new Date().toISOString().slice(0, 7).replace('-', '');
  const prefix = `GC-${month}-`;
  const result = await client.query(
    `SELECT COALESCE(MAX((SUBSTRING(invoice_number FROM $2))::int), 0) + 1 AS seq
       FROM billing_invoices
      WHERE invoice_number LIKE $1
        AND SUBSTRING(invoice_number FROM $2) ~ '^[0-9]+$'`,
    [`${prefix}%`, prefix.length + 1]
  );
  return `${prefix}${String(result.rows[0].seq).padStart(4, '0')}`;
}
