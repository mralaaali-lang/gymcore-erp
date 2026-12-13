import type { PoolClient } from 'pg';

/**
 * رقم الفاتورة التالي بصيغة GC-YYYYMM-NNNN.
 *
 * الرقم بيجي من تسلسل قاعدة بيانات (`billing_invoice_number_seq`)، مش من
 * `MAX(...)` ولا `count(*)`. السبب: جدول الفواتير عليه RLS مفعّل بـFORCE،
 * فقراءة MAX من اتصال المنصة مكانتش بتشوف كل الصفوف وترجّع نفس الرقم كل مرة
 * → «duplicate key value violates unique constraint» و500 للمستخدم عند
 * إصدار فاتورة من العقد. التسلسل بيضمن رقم فريد مهما كانت الصلاحيات أو
 * الفواتير الملغية.
 */
export async function nextInvoiceNumber(client: PoolClient): Promise<string> {
  const month = new Date().toISOString().slice(0, 7).replace('-', '');
  const seq = await client.query(`SELECT nextval('billing_invoice_number_seq') AS n`);
  return `GC-${month}-${String(seq.rows[0].n).padStart(4, '0')}`;
}
