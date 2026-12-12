import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';
import logger from '../config/logger';
import { arabicIssueMessage, fieldLabel } from '../validators/messages.ar';

export function validate(schema: ZodSchema, source: 'body' | 'query' | 'params' = 'body') {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      const data = schema.parse(req[source]);
      req[source] = data;
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        // الرسالة اللي المستخدم بيقراها عربية، واسم الحقل بيتعرض عربي في
        // `label` بدل المفتاح الإنجليزي — الحقل نفسه في `field` عشان
        // الواجهة تعلّم الإدخال الغلط.
        const details = error.errors.map((e) => {
          const field = e.path.join('.');
          return {
            field,
            label: fieldLabel(field),
            message: arabicIssueMessage(e as unknown as { message?: string; code?: string }),
          };
        });
        logger.warn('Validation failed', { path: req.originalUrl, details });
        res.status(400).json({
          error: details.length === 1 ? details[0].message : 'في بيانات غير صحيحة — راجع الحقول المعلّمة',
          details,
        });
        return;
      }
      res.status(400).json({ error: 'بيانات الطلب غير صحيحة.' });
    }
  };
}
