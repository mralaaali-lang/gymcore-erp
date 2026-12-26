import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { authenticateAndIsolateTenant, requireRole } from '../middleware/auth';
import { requirePermission, requireAnyPermission } from '../middleware/permission';
import { validate } from '../middleware/validate';
import { passwordPolicyPayload } from '../validators/passwordPolicy';
import { authRateLimit, qrRateLimit } from '../middleware/rateLimit';

const photoStorage = multer.diskStorage({
  destination: path.resolve(__dirname, '../../uploads/members'),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    cb(null, `photo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
  },
});
const uploadPhoto = multer({
  storage: photoStorage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = /\.(jpg|jpeg|png|gif|webp)$/i;
    if (allowed.test(path.extname(file.originalname))) {
      cb(null, true);
    } else {
      cb(new Error('Only image files (jpg, jpeg, png, gif, webp) are allowed.'));
    }
  },
});
import {
  createPendingAction,
  processPendingAction,
  listPendingActions,
} from '../controllers/pendingActions';
import {
  verifyAndRegisterAttendance,
  getTodayAttendance,
  manualCheckIn,
  checkOutAttendance, // §34ح
  lookupMembersForCheckIn, // §35ب
  verifyPublicQrPass,
} from '../controllers/attendance';
import {
  bookFitnessClass,
  cancelClassBooking,
  getMyBookings,
  requestSubscriptionFreeze,
  getMyFreezeRequest,
  listFreezeRequests,
  approveFreezeRequest,
  rejectFreezeRequest,
} from '../controllers/bookings';
import {
  listMembers,
  getMemberStats, // §34ح
  getMemberById,
  createMember,
  updateMember,
  archiveMember,
  blacklistMember, unblacklistMember,
  resetMemberPin,
  cancelSubscription,
  memberLoginCodesBulk,
  memberLoginCodesPending,
} from '../controllers/members';
import {
  staffLogin,
  enterDemo,
  staffLoginByCode,
  forgotLoginCode,
  refreshAccessToken,
  staffLogout,
  createStaffAccount,
  forgotPassword,
  getAuthMe,
  resetPassword,
  listSessions,
  revokeSession,
  revokeAllOtherSessions,
} from '../controllers/auth';
import { listOffers, listAllOffers, createOffer, updateOffer, deleteOffer } from '../controllers/offers';
import { createOfferSchema, updateOfferSchema, createSportSchema, updateSportSchema, createSubscriptionSchema, updateSubscriptionSchema, createPtEnrollmentSchema } from '../validators/schemas';
import { listSports, createSport, updateSport, deleteSport } from '../controllers/sports';
import { listQuickSessions, createQuickSession } from '../controllers/quickSessions';
import {
  listPtEnrollments, createPtEnrollment, consumePtSession, cancelPtEnrollment, ptReport,
} from '../controllers/privateTraining';
import {
  listLeaves, requestLeave, decideLeave, leaveBalances,
  listAdjustments, createAdjustment, deleteAdjustment, repayAdvance,
  generatePayroll, getPayroll, approvePayroll, payPayroll, deletePayrollRun,
  listContracts, createContract, deleteContract,
  getHrAttendance, saveHrAttendance, selfCheckin,
} from '../controllers/hr';
import {
  createLeaveSchema, decideLeaveSchema, createAdjustmentSchema, repayAdvanceSchema,
  generatePayrollSchema, createHrContractSchema, saveAttendanceSchema, selfCheckinSchema,
} from '../validators/schemas';
import { listSubscriptions, createSubscription, updateSubscription } from '../controllers/subscriptions';
import {
  loginSchema,
  qrAttendanceSchema,
  manualCheckinSchema,
  classBookingSchema, createFitnessClassSchema, updateFitnessClassSchema,
  freezeSubscriptionSchema,
  pendingActionSchema,
  processPendingSchema,
  createMemberSchema,
  archiveMemberSchema,
  updateMemberSchema,
  blacklistMemberSchema,
  createStaffSchema,
  paginationSchema,
  createLeadSchema,
  updateLeadSchema,
  earnPointsSchema,
  redeemPointsSchema,
  createRewardSchema,
  sendNotificationSchema,
  createProductSchema,
  createPaymentSchema,
  voidPaymentSchema,
  createExpenseSchema,
  createRefundSchema,
  createStaffSchemaV2,
  createSaleSchema,
  createPurchaseSchema,
  createSupplierSchema,
  createDebtSchema,
  openCashboxSchema,
  createAnnouncementSchema,
  createPtPackageSchema,
  createPtSessionSchema,
  updateSettingsSchema,
  updateProductSchema,
  updateStaffSchema,
  closeCashboxSchema,
  payDebtSchema,
  completePtSessionSchema,
  registerPushSchema,
  refreshTokenSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  cancelSubscriptionSchema,
  sendBulkNotificationSchema,
  memberLoginSchema,
  staffLoginByCodeSchema,
  forgotLoginCodeSchema,
  createSubscriptionPaymentSchema,
  unregisterPushSchema,
} from '../validators/schemas';
import {
  listLeads, getLeadById, createLead, updateLead, deleteLead, getLeadStats,
} from '../controllers/crm';
import { getRetentionRate, getPeakHours, getRevenueForecast, getEnrollmentTrend, getRevenueBreakdown, getBusinessMetrics, getEngagement, getMarketingFunnel, getGymReferrals, getReportsOverview, getMembersReport, getFinancialReport, getAttendanceReport, getSubscriptionsReport, getAbsentReport, getEmployeeSalesReport } from '../controllers/analytics';
// §41 — trainer daily progress logs (table: trainer_progress_logs, migration 069)
import {
  getTodayProgress, getProgressHistory, saveProgressLog, updateProgressLog, deleteProgressLog,
} from '../controllers/trainerProgress';
import { getExpiringSoon, getInactiveMembers, getOverdueDebts, getNavBadges, getAlertsCenter } from '../controllers/dashboard';
import { handlePaymentWebhook } from '../controllers/webhooks';
import { webhookIdempotency } from '../middleware/webhookIdempotency';
import { verifyPaymentWebhookSignature } from '../middleware/webhookAuth';
import { planGuard } from '../middleware/planGuard';
import { createSubscriptionPayment, handleSubscriptionWebhook, getGymSubscription } from '../controllers/tenantBilling';
import {
  getPointsBalance, earnPoints, redeemPoints, listRewards, createReward, getPointsHistory,
} from '../controllers/loyalty';
import { getCustomer360, getMemberSearch } from '../controllers/customer360';
import {
  getMemberInsights, predictChurn, getWorkoutRecommendation,
} from '../controllers/aiCoachController';
import { sendNotification, sendBulkNotification, getWhatsappStatus, listGymNotifications, markGymNotificationRead } from '../controllers/notifications';
import {
  memberLogin, getMyProfile, getMyVisits, getMySubscription,
  getUpcomingClasses, getMyPoints, getMy360,
  registerPushToken, unregisterPushToken,
} from '../controllers/mobile';
import {
  listPayments, createPayment, voidPayment, listExpenses, createExpense, listExpenseCategories,
  listSales, createSale, listPurchases, createPurchase,
  listSuppliers, createSupplier,
  listDebts, createDebt, payDebt,
  listCashboxSessions, openCashbox, closeCashbox, getFinanceSummary,
  getCashbook, listSessionLedger, listMovements, createRefund, getShiftReport,
} from '../controllers/finance';
// §34ج — الاستيراد الحقيقي (CSV) لستة كيانات
import { importData } from '../controllers/importData';
import {
  completeStitchOrderHandler, listStitchOrdersHandler, getStitchOrderHandler,
} from '../controllers/stitch';
import {
  listProducts, getProduct, createProduct, updateProduct, deleteProduct,
} from '../controllers/products';
// §37ب — جدول الحصص الحقيقي للإدارة (fitness_classes CRUD)
import {
  listClasses, createClass, updateClass, deleteClass,
} from '../controllers/classes';
import {
  listStaff, getStaff, createStaff, updateStaff, deleteStaff,
  listTrainers, listCoachesSummary,
  listShifts, clockIn, clockOut, bulkClockInCoaches, updateShift,
  listCoachAttendance, coachAttendanceReport,
  listPayroll, processPayroll, getStaffAttendanceSummary,
  resetStaffLoginCode, staffLoginCodesBulk,
} from '../controllers/staff';
import {
  listPtPackages, createPtPackage,
  listPtSessions, createPtSession, completePtSession,
} from '../controllers/training';
import {
  listAnnouncements, createAnnouncement,
  getSettings, updateSettings, setApprovalCode, clearApprovalCode,
} from '../controllers/gym';
import { resetGym } from '../controllers/gymReset';
import { getSetupProgress } from '../controllers/setup';
import { getPublicBranding } from '../controllers/branding';
import { listWorkflows, updateWorkflow, triggerWorkflow } from '../controllers/workflows';
// §63 — التبويبات الناقصة (تقارير POS / محتوى الموقع / حملات الصالة)
import { getRolesMatrix, listAuditLogs } from '../controllers/roles';
import { getPosReport } from '../controllers/posReports';
import { getWebsiteContent } from '../controllers/websiteContent';
import {
  listGymCampaigns, createGymCampaign, updateGymCampaignStatus, deleteGymCampaign,
} from '../controllers/gymMarketing';

const router = Router();

// ====================================================================
// HEALTH CHECK — Public (no auth)
// ====================================================================
router.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ====================================================================
// AUTH ROUTES — Public with rate limiting
// ====================================================================
// سياسة كلمة المرور: الواجهة بتعرض نفس الشروط اللي السيرفر بيرفض بيها.
router.get('/auth/password-policy', (_req, res) => { res.json({ data: passwordPolicyPayload() }); });
router.post('/auth/login', authRateLimit, validate(loginSchema), staffLogin);
router.post('/auth/refresh', authRateLimit, validate(refreshTokenSchema), refreshAccessToken);
router.get('/auth/me', authenticateAndIsolateTenant, getAuthMe);
router.post('/auth/logout', staffLogout);
router.post('/auth/register', authRateLimit, authenticateAndIsolateTenant, requirePermission('staff.manage'), validate(createStaffSchema), createStaffAccount);
router.post('/auth/forgot-password', authRateLimit, validate(forgotPasswordSchema), forgotPassword);
router.post('/auth/reset-password', authRateLimit, validate(resetPasswordSchema), resetPassword);
// Phone + code sign-in for receptionist/coach accounts, and the self-service
// recovery both code screens use ("أرسل لي الكود"). Rate-limited like the rest
// of this block: the code space is 4 digits, so the limiter is the only thing
// standing between an attacker and a brute-forced login.
router.post('/auth/staff-login', authRateLimit, validate(staffLoginByCodeSchema), staffLoginByCode);
router.post('/auth/forgot-code', authRateLimit, validate(forgotLoginCodeSchema), forgotLoginCode);

// ====================================================================
// DEMO GYM — Public, one click, no password
// ====================================================================
// Signs the caller in as the demo gym's manager so the console can be shown
// on a phone without an account. Only the demo gym (subdomain from
// DEMO_GYM_SUBDOMAIN) is ever touched; DEMO_GYM=false turns it off.
router.post('/api/demo/enter', authRateLimit, enterDemo);

// ====================================================================
// PAYMENT WEBHOOKS — Public (signed by payment providers)
// ====================================================================
router.post('/api/webhooks/payments', verifyPaymentWebhookSignature, webhookIdempotency({ gateway: 'paymob' }), handlePaymentWebhook);

// ====================================================================
// WHATSAPP WEBHOOK — Public for incoming message status
// ====================================================================
router.post('/api/webhooks/whatsapp', (req, res) => {
  res.status(200).json({ received: true });
});

// ====================================================================
// PUBLIC QR PASS VERIFICATION — No JWT (QR scanner hardware)
// ====================================================================
router.post('/api/auth/verify-pass', qrRateLimit, verifyPublicQrPass);

// ====================================================================
// PUBLIC BRANDING — footer/app-name/logo only (no auth: display fields).
// ====================================================================
router.get('/api/branding-public', getPublicBranding);

// ====================================================================
// AUTHENTICATED ROUTES — All require valid JWT + Tenant Isolation
// ====================================================================
router.use('/api', authenticateAndIsolateTenant);

// ====================================================================
// MEMBERS
// ====================================================================
router.get('/api/members', requirePermission('members.view'), listMembers);
// §34ح — stats cards; registered BEFORE /:id so 'stats' is never treated as a member id.
router.get('/api/members/stats', requirePermission('members.stats'), getMemberStats);
router.get('/api/members/me', requirePermission('portal.access'), getMyProfile);
router.get('/api/members/:id', requirePermission('members.view'), getMemberById);
router.post('/api/members', requirePermission('members.create'), planGuard({ checkMembers: true }), validate(createMemberSchema), createMember);
router.put('/api/members/:id', requirePermission('members.edit'), validate(updateMemberSchema), updateMember);
// أرشفة (soft delete) — كان مفيش أي مسار لشيل عضو من المنصة
router.delete('/api/members/:id', requirePermission('members.edit'), validate(archiveMemberSchema), archiveMember);
router.put('/api/members/:id/blacklist', requirePermission('members.blacklist'), validate(blacklistMemberSchema), blacklistMember);
router.put('/api/members/:id/unblacklist', requirePermission('members.blacklist'), unblacklistMember);
// رمز الدخول غير قابل للاسترجاع (هاش فقط) — التوليد من جديد هو الطريق الصادق الوحيد.
router.post('/api/members/:id/pin-reset', requirePermission('members.codes'), resetMemberPin);
// الحشد: توليد أكواد الدخول الناقصة على دفعات (bcrypt مقيس 157ms/كود)، أي
// عميل يعيد النداء على `remaining` حتى الصفر — لا طلب طويل العمر.
router.get('/api/members/login-codes/pending', requirePermission('members.codes'), memberLoginCodesPending);
router.post('/api/members/login-codes/bulk', requirePermission('members.codes'), memberLoginCodesBulk);
// §34ج — استيراد CSV الحقيقي (tabs/Settings→MigrationTab) — كل صف يُكتب فعلًا
// أو يُرفض برسالة صادقة، بلا أي توست وهمي.
router.post('/api/import/:type', requirePermission('settings.manage'), importData);
router.post('/api/subscriptions/:subscriptionId/cancel', requirePermission('subscriptions.cancel'), validate(cancelSubscriptionSchema), cancelSubscription);
// §34ي — صفحة الاشتراكات: قائمة مفلترة + إحصائيات من نفس الصفوف، وإنشاء
// اشتراك يولّد دفعة ودينًا عند الجزئي/الآجل (كل الحسابات سيرفرية).
router.get('/api/subscriptions', requirePermission('subscriptions.view'), listSubscriptions);
router.post('/api/subscriptions', requirePermission('subscriptions.create'), validate(createSubscriptionSchema), createSubscription);
// تعديل بيانات التعيين فقط (رياضة/مدرب/أيام) — بلا أثر مالي، والملغي خارج النطاق.
router.put('/api/subscriptions/:id', requirePermission('subscriptions.cancel'), validate(updateSubscriptionSchema), updateSubscription);

// ====================================================================
// MEMBERSHIP OFFERS
// ====================================================================
router.get('/api/membership-offers', requirePermission('plans.view'), listOffers);
// §33ب — offers are the single source of truth for plans: manager CRUD here,
// and the only honest lifecycle is deactivate (subscriptions reference rows).
router.get('/api/membership-offers/manage', requirePermission('plans.manage'), listAllOffers);
router.post('/api/membership-offers', requirePermission('plans.manage'), validate(createOfferSchema), createOffer);
router.put('/api/membership-offers/:id', requirePermission('plans.manage'), validate(updateOfferSchema), updateOffer);
router.delete('/api/membership-offers/:id', requirePermission('plans.manage'), deleteOffer);
router.get('/api/sports', requirePermission('plans.view'), listSports);
router.post('/api/sports', requirePermission('plans.manage'), validate(createSportSchema), createSport);
router.put('/api/sports/:id', requirePermission('plans.manage'), validate(updateSportSchema), updateSport);
router.delete('/api/sports/:id', requirePermission('plans.manage'), deleteSport);
router.get('/api/quick-sessions', requirePermission('attendance.quick_session'), listQuickSessions);
router.post('/api/quick-sessions', requirePermission('attendance.quick_session'), createQuickSession);
router.get('/api/pt-enrollments', requirePermission('training.admin'), listPtEnrollments);
router.post('/api/pt-enrollments', requirePermission('training.admin'), validate(createPtEnrollmentSchema), createPtEnrollment);
router.post('/api/pt-enrollments/:id/consume', requirePermission('training.admin'), consumePtSession);
router.post('/api/pt-enrollments/:id/cancel', requirePermission('training.admin'), cancelPtEnrollment);
router.get('/api/pt-enrollments/report', requirePermission('training.admin'), ptReport);

// ====================================================================
// HR — شئون الموظفين (manager only; self-checkin also receptionist)
// ====================================================================
router.get('/api/hr/leaves', requirePermission('hr.view'), listLeaves);
router.post('/api/hr/leaves', requirePermission('hr.manage'), validate(createLeaveSchema), requestLeave);
router.post('/api/hr/leaves/:id/decision', requirePermission('hr.manage'), validate(decideLeaveSchema), decideLeave);
router.get('/api/hr/leave-balances', requirePermission('hr.view'), leaveBalances);
router.get('/api/hr/adjustments', requirePermission('hr.view'), listAdjustments);
router.post('/api/hr/adjustments', requirePermission('hr.manage'), validate(createAdjustmentSchema), createAdjustment);
router.delete('/api/hr/adjustments/:id', requirePermission('hr.manage'), deleteAdjustment);
router.post('/api/hr/adjustments/:id/repay', requirePermission('hr.manage'), validate(repayAdvanceSchema), repayAdvance);
router.post('/api/hr/payroll/generate', requirePermission('hr.manage'), validate(generatePayrollSchema), generatePayroll);
router.get('/api/hr/payroll', requirePermission('hr.view'), getPayroll);
router.post('/api/hr/payroll/:id/approve', requirePermission('hr.manage'), approvePayroll);
router.post('/api/hr/payroll/:id/pay', requirePermission('hr.manage'), payPayroll);
router.delete('/api/hr/payroll/:id', requirePermission('hr.manage'), deletePayrollRun);
router.get('/api/hr/contracts', requirePermission('hr.view'), listContracts);
router.post('/api/hr/contracts', requirePermission('hr.manage'), validate(createHrContractSchema), createContract);
router.delete('/api/hr/contracts/:id', requirePermission('hr.manage'), deleteContract);
router.get('/api/hr/attendance', requirePermission('hr.view'), getHrAttendance);
router.post('/api/hr/attendance', requirePermission('hr.manage'), validate(saveAttendanceSchema), saveHrAttendance);
router.post('/api/staff/self-checkin', requirePermission('shift.self'), validate(selfCheckinSchema), selfCheckin);
// ====================================================================
// ATTENDANCE & QR CHECK-IN
// ====================================================================
router.post('/api/attendance/qr', qrRateLimit, requirePermission('attendance.checkin'), validate(qrAttendanceSchema), verifyAndRegisterAttendance);
router.post('/api/attendance/manual', requirePermission('attendance.checkin'), validate(manualCheckinSchema), manualCheckIn);
// §35ب — unified check-in field lookup (name / phone / member UUID).
router.get('/api/attendance/lookup', requirePermission('attendance.checkin'), lookupMembersForCheckIn);
router.get('/api/attendance/today', requirePermission('attendance.view'), getTodayAttendance);
// §34ح — manual check-out of an open session (front desk button).
router.post('/api/attendance/checkout', requirePermission('attendance.checkin'), checkOutAttendance);

// ====================================================================
// PHOTO UPLOAD — Staff-accessible member photo upload
// ====================================================================
router.post('/api/upload/photo', requirePermission('members.edit'), (req, res) => {
  uploadPhoto.single('photo')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'Upload failed.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'No file uploaded.' });
      return;
    }
    res.json({ data: { url: `/uploads/members/${req.file.filename}` } });
  });
});

// ====================================================================
// PENDING ACTIONS — Anti-Tampering Change Request System
// ====================================================================
router.post('/api/pending-actions', requirePermission('members.edit'), validate(pendingActionSchema), createPendingAction);
router.put('/api/pending-actions/process', requirePermission('settings.manage'), validate(processPendingSchema), processPendingAction);
router.get('/api/pending-actions', requirePermission('settings.view'), listPendingActions);

// ====================================================================
// CLASS BOOKINGS — Mobile App Endpoints (Member Token)
// ====================================================================
router.post('/api/classes/book', requirePermission('portal.access'), planGuard({ requireFeatures: ['class_booking'] }), validate(classBookingSchema), bookFitnessClass);
router.put('/api/classes/cancel/:booking_id', requirePermission('portal.access'), cancelClassBooking);
router.get('/api/classes/my-bookings', requirePermission('portal.access'), getMyBookings);

// §37ب — إدارة الجدول: القراءة للمدير/الاستقبال/المدرب، والكتابة للمدير فقط.
router.get('/api/classes', requirePermission('classes.view'), listClasses);
router.post('/api/classes', requirePermission('classes.manage'), validate(createFitnessClassSchema), createClass);
router.put('/api/classes/:id', requirePermission('classes.manage'), validate(updateFitnessClassSchema), updateClass);
router.delete('/api/classes/:id', requirePermission('classes.manage'), deleteClass);

// ====================================================================
// SUBSCRIPTION FREEZE — Mobile App Endpoint (Member Token)
// ====================================================================
router.post('/api/subscriptions/freeze', requirePermission('portal.access'), validate(freezeSubscriptionSchema), requestSubscriptionFreeze);
router.get('/api/subscriptions/freeze/request', requirePermission('portal.access'), getMyFreezeRequest);
// الصالة: قائمة طلبات التجميد + موافقة/رفض (التجميد مابيتنفّذش غير بعد الموافقة)
router.get('/api/freeze-requests', requirePermission('subscriptions.view'), listFreezeRequests);
router.post('/api/freeze-requests/:id/approve', requirePermission('subscriptions.cancel'), approveFreezeRequest);
router.post('/api/freeze-requests/:id/reject', requirePermission('subscriptions.cancel'), rejectFreezeRequest);

// ====================================================================
// CRM / LEAD MANAGEMENT
// ====================================================================
router.get('/api/crm/leads', requirePermission('crm.view'), listLeads);
router.get('/api/crm/leads/stats', requirePermission('settings.view'), getLeadStats);
router.get('/api/crm/leads/:id', requirePermission('crm.view'), getLeadById);
router.post('/api/crm/leads', requirePermission('crm.manage'), validate(createLeadSchema), createLead);
router.put('/api/crm/leads/:id', requirePermission('crm.manage'), validate(updateLeadSchema), updateLead);
router.delete('/api/crm/leads/:id', requirePermission('settings.manage'), deleteLead);

// ====================================================================
// BI ANALYTICS
// ====================================================================
router.get('/api/analytics/retention-rate', requirePermission('reports.view'), getRetentionRate);
router.get('/api/analytics/peak-hours', requirePermission('reports.attendance'), getPeakHours);
router.get('/api/analytics/revenue-forecast', requirePermission('reports.view'), getRevenueForecast);
router.get('/api/analytics/enrollment-trend', requirePermission('reports.view'), getEnrollmentTrend);
router.get('/api/analytics/revenue-breakdown', requirePermission('reports.view'), getRevenueBreakdown);
router.get('/api/analytics/business-metrics', requirePermission('reports.view'), getBusinessMetrics); // §34أ
router.get('/api/analytics/engagement', requirePermission('reports.attendance'), getEngagement); // §34ب
router.get('/api/analytics/marketing-funnel', requirePermission('reports.view'), getMarketingFunnel); // §34ت
router.get('/api/marketing/referrals', requirePermission('reports.view'), getGymReferrals); // §40-M5 — real gym-scoped referrals
router.get('/api/reports/overview', requirePermission('reports.attendance'), getReportsOverview);
router.get('/api/reports/members', requirePermission('reports.attendance'), getMembersReport);
router.get('/api/reports/financial', requirePermission('reports.financial'), getFinancialReport);
router.get('/api/reports/attendance', requirePermission('reports.attendance'), getAttendanceReport);
router.get('/api/reports/subscriptions', requirePermission('reports.view'), getSubscriptionsReport);
router.get('/api/reports/absent', requirePermission('reports.attendance'), getAbsentReport);
router.get('/api/reports/employee-sales', requirePermission('reports.sales'), getEmployeeSalesReport);
// §63 — تقرير POS: كل مقياس من pos_orders/pos_order_items بنفس نافذة الفلتار.
router.get('/api/reports/pos', requirePermission('reports.sales'), getPosReport);
// §63 — محتوى الموقع: قراءات حيه لتبويبات كانت «قيد التطوير».
router.get('/api/website/content', requirePermission('settings.view'), getWebsiteContent);
// §63 — حملات الصالة على نفس جدول المنصة، معزولة بالحرف في WHERE (الجدول بلا RLS).
router.get('/api/marketing/campaigns', requirePermission('marketing.manage'), listGymCampaigns);
router.post('/api/marketing/campaigns', requirePermission('marketing.manage'), createGymCampaign);
router.patch('/api/marketing/campaigns/:id/status', requirePermission('marketing.manage'), updateGymCampaignStatus);
router.delete('/api/marketing/campaigns/:id', requirePermission('marketing.manage'), deleteGymCampaign);

// ====================================================================
// MANAGER DASHBOARD — "needs your action" feeds (§24, read-only)
// ====================================================================
router.get('/api/dashboard/expiring-soon', requirePermission('reports.view'), getExpiringSoon);
router.get('/api/dashboard/inactive-members', requirePermission('reports.attendance'), getInactiveMembers);
router.get('/api/dashboard/overdue-debts', requirePermission('reports.view'), getOverdueDebts);
router.get('/api/nav/badges', requirePermission('members.view'), getNavBadges); // §35أ
router.get('/api/notifications/center', requirePermission('reports.view'), getAlertsCenter);

// ====================================================================
// LOYALTY POINTS & REWARDS
// ====================================================================
router.get('/api/loyalty/points/:member_id', requirePermission('loyalty.manage'), getPointsBalance);
router.post('/api/loyalty/earn', requirePermission('loyalty.manage'), validate(earnPointsSchema), earnPoints);
router.post('/api/loyalty/redeem', requirePermission('portal.access'), validate(redeemPointsSchema), redeemPoints);
router.get('/api/loyalty/rewards', requireAnyPermission('loyalty.manage', 'portal.access'), listRewards);
router.post('/api/loyalty/rewards', requirePermission('loyalty.manage'), validate(createRewardSchema), createReward);
router.get('/api/loyalty/history/:member_id', requirePermission('loyalty.manage'), getPointsHistory);

// ====================================================================
// CUSTOMER 360 — Unified Member View
// §32 fix: the static '/search' path must be registered BEFORE the
// '/:member_id' param route — express matches in order, so previously
// GET /api/customer360/search hit getCustomer360 with member_id="search"
// and 500'd ("invalid input syntax for type uuid").
// ====================================================================
router.get('/api/customer360/search', requirePermission('members.detail'), getMemberSearch);
router.get('/api/customer360/me', requirePermission('portal.access'), getMy360);
router.get('/api/customer360/:member_id', requirePermission('members.detail'), getCustomer360);

// ====================================================================
// AI COACH — Insights & Recommendations
// ====================================================================
router.get('/api/ai-coach/insights/:member_id', requirePermission('training.admin'), getMemberInsights);
router.get('/api/ai-coach/churn-prediction', requirePermission('reports.view'), predictChurn);
router.get('/api/ai-coach/workout/:member_id', requireRole('manager', 'member'), getWorkoutRecommendation);

// ====================================================================
// WHATSAPP NOTIFICATIONS
// ====================================================================
router.post('/api/notifications/send', requirePermission('notifications.send'), validate(sendNotificationSchema), sendNotification);
router.post('/api/notifications/bulk', requirePermission('notifications.send'), validate(sendBulkNotificationSchema), sendBulkNotification);
router.get('/api/notifications/status', requirePermission('notifications.send'), getWhatsappStatus);
router.get('/api/notifications', requirePermission('notifications.view'), listGymNotifications);
router.patch('/api/notifications/:id/read', requirePermission('notifications.view'), markGymNotificationRead);

// ====================================================================

// ====================================================================
// MOBILE / MEMBER ENDPOINTS
// ====================================================================
router.post('/auth/member-login', authRateLimit, validate(memberLoginSchema), memberLogin);
router.get('/api/attendance/my-visits', requirePermission('portal.access'), getMyVisits);
router.get('/api/subscriptions/my', requirePermission('portal.access'), getMySubscription);
router.get('/api/classes/upcoming', requirePermission('portal.access'), getUpcomingClasses);
router.get('/api/loyalty/my-points', requirePermission('portal.access'), getMyPoints);
router.post('/api/push/register', requirePermission('portal.access'), validate(registerPushSchema), registerPushToken);
router.post('/api/push/unregister', requirePermission('portal.access'), validate(unregisterPushSchema), unregisterPushToken);

// ====================================================================
// PRODUCTS / INVENTORY
// ====================================================================
router.get('/api/products', requirePermission('products.view'), listProducts);
router.get('/api/products/:id', requirePermission('products.view'), getProduct);
router.post('/api/products', requirePermission('products.manage'), planGuard({ requireFeatures: ['products'] }), validate(createProductSchema), createProduct);
router.put('/api/products/:id', requirePermission('products.manage'), validate(updateProductSchema), updateProduct);
router.delete('/api/products/:id', requirePermission('products.manage'), deleteProduct);

// ====================================================================
// FINANCE — Payments, Expenses, Sales, Purchases, Suppliers, Debts, Cashbox
// ====================================================================
router.get('/api/finance/payments', requirePermission('payments.view'), listPayments);
router.post('/api/finance/payments', requirePermission('payments.collect'), validate(createPaymentSchema), createPayment);
router.post('/api/finance/payments/:id/void', requirePermission('payments.void'), validate(voidPaymentSchema), voidPayment);
router.get('/api/finance/expenses', requirePermission('expenses.view'), listExpenses);
router.post('/api/finance/expenses', requirePermission('expenses.manage'), validate(createExpenseSchema), createExpense);
router.get('/api/finance/expense-categories', requirePermission('expenses.view'), listExpenseCategories);
router.get('/api/finance/sales', requirePermission('reports.sales'), listSales);
router.post('/api/finance/sales', requirePermission('products.sell'), validate(createSaleSchema), createSale);
router.get('/api/finance/purchases', requirePermission('finance.suppliers'), listPurchases);
router.post('/api/finance/purchases', requirePermission('finance.suppliers'), planGuard({ requireFeatures: ['inventory'] }), validate(createPurchaseSchema), createPurchase);
router.get('/api/finance/suppliers', requirePermission('finance.suppliers'), listSuppliers);
router.post('/api/finance/suppliers', requirePermission('finance.suppliers'), validate(createSupplierSchema), createSupplier);
router.get('/api/finance/debts', requirePermission('finance.debts'), listDebts);
router.post('/api/finance/debts', requirePermission('finance.debts'), validate(createDebtSchema), createDebt);
router.post('/api/finance/debts/:id/pay', requirePermission('payments.collect'), validate(payDebtSchema), payDebt);
router.get('/api/finance/cashbox', requirePermission('finance.cashbox'), listCashboxSessions);
router.post('/api/finance/cashbox/open', requirePermission('finance.cashbox'), validate(openCashboxSchema), openCashbox);
router.post('/api/finance/cashbox/close', requirePermission('finance.cashbox'), validate(closeCashboxSchema), closeCashbox);
router.get('/api/finance/cashbox/:id/ledger', requirePermission('finance.cashbox'), listSessionLedger); // §34ث
router.get('/api/finance/cashbox/:id/report', requirePermission('finance.cashbox'), getShiftReport);
router.get('/api/finance/cashbook', requirePermission('finance.view'), getCashbook); // §34ث
router.get('/api/finance/movements', requirePermission('finance.view'), listMovements);
router.post('/api/finance/refunds', requirePermission('payments.refund'), validate(createRefundSchema), createRefund);
router.get('/api/finance/summary', requirePermission('finance.view'), getFinanceSummary);

// ====================================================================
// TENANT BILLING — Subscription payments + webhooks
// ====================================================================
router.post('/api/billing/subscription/pay', requirePermission('settings.manage'), validate(createSubscriptionPaymentSchema), createSubscriptionPayment);
router.post('/api/billing/webhook/subscription', handleSubscriptionWebhook);
router.get('/api/billing/subscription', requirePermission('settings.view'), getGymSubscription);

// ====================================================================
// STAFF / USERS / TRAINERS / SHIFTS / HR
// ====================================================================
router.get('/api/staff', requirePermission('staff.view'), listStaff);
// أكواد الدخول (083) — قبل /api/staff/:id حتى لا يُقرأ المسار كمعرّف موظف.
router.post('/api/staff/login-codes/bulk', requirePermission('staff.manage'), staffLoginCodesBulk);
router.post('/api/staff/:id/login-code-reset', requirePermission('staff.manage'), resetStaffLoginCode);
router.get('/api/staff/:id', requirePermission('staff.view'), getStaff);
router.post('/api/staff', requirePermission('staff.manage'), planGuard({ checkStaff: true }), validate(createStaffSchemaV2), createStaff);
router.put('/api/staff/:id', requirePermission('staff.manage'), validate(updateStaffSchema), updateStaff);
router.delete('/api/staff/:id', requirePermission('staff.manage'), deleteStaff);
router.get('/api/trainers', requirePermission('staff.directory'), listTrainers);
router.get('/api/staff/coaches/summary', requirePermission('staff.view'), listCoachesSummary);
router.get('/api/staff/shifts', requirePermission('staff.view'), listShifts);
router.post('/api/staff/clock-in', requirePermission('shift.self'), clockIn);
router.post('/api/staff/clock-in-bulk', requirePermission('staff.manage'), bulkClockInCoaches);
router.put('/api/staff/shifts/:id', requirePermission('staff.manage'), updateShift);
router.get('/api/staff/coaches/attendance', requirePermission('hr.view'), listCoachAttendance);
router.get('/api/staff/coaches/attendance-report', requirePermission('hr.view'), coachAttendanceReport);
router.post('/api/staff/clock-out', requirePermission('shift.self'), clockOut);
router.get('/api/hr/payroll', requirePermission('hr.view'), listPayroll);
router.post('/api/hr/payroll', requirePermission('hr.manage'), processPayroll);
router.get('/api/hr/staff-attendance', requirePermission('hr.view'), getStaffAttendanceSummary);

// ====================================================================
// TRAINING — PT Packages & Sessions
// ====================================================================
router.get('/api/training/packages', requirePermission('training.admin'), listPtPackages);
router.post('/api/training/packages', requirePermission('training.admin'), planGuard({ requireFeatures: ['training'] }), validate(createPtPackageSchema), createPtPackage);
router.get('/api/training/sessions', requirePermission('training.admin'), listPtSessions);
router.post('/api/training/sessions', requirePermission('training.admin'), validate(createPtSessionSchema), createPtSession);
router.put('/api/training/sessions/:id/complete', requirePermission('training.admin'), validate(completePtSessionSchema), completePtSession);

// ====================================================================
// TRAINER PROGRESS — daily logs (§41, migration 069)
// coach: own rows only; manager: read anyone in the gym (trainer_id param).
// ====================================================================
router.get('/api/trainer-progress/today', requirePermission('training.view'), getTodayProgress);
router.get('/api/trainer-progress/history', requirePermission('training.view'), getProgressHistory);
router.post('/api/trainer-progress', requirePermission('training.manage'), saveProgressLog);
router.put('/api/trainer-progress/:id', requirePermission('training.manage'), updateProgressLog);
router.delete('/api/trainer-progress/:id', requirePermission('training.manage'), deleteProgressLog);

// ====================================================================
// GYM — Announcements & Settings
// ====================================================================
router.get('/api/announcements', requireAnyPermission('members.view', 'portal.access'), listAnnouncements);
router.post('/api/announcements', requirePermission('notifications.send'), validate(createAnnouncementSchema), createAnnouncement);
router.get('/api/settings', requirePermission('settings.view'), getSettings);
router.put('/api/settings', requirePermission('settings.manage'), validate(updateSettingsSchema), updateSettings);
// Owner approval code for money that leaves the drawer. Only a manager may set
// or clear it; the check itself lives in the money controllers.
router.post('/api/gym/approval-code', requirePermission('settings.manage'), requireRole('manager'), setApprovalCode);
router.delete('/api/gym/approval-code', requirePermission('settings.manage'), requireRole('manager'), clearApprovalCode);
router.post('/api/gym/reset', requirePermission('system.reset'), resetGym);

// ====================================================================
// SESSION MANAGEMENT — View & revoke active sessions
// ====================================================================
router.get('/api/auth/sessions', requirePermission('session.self'), listSessions);
router.delete('/api/auth/sessions/:jti', requirePermission('session.self'), revokeSession);
router.post('/api/auth/sessions/revoke-others', requirePermission('session.self'), revokeAllOtherSessions);

// ====================================================================
// SETUP — Onboarding progress check (single endpoint replaces 8 queries)
// ====================================================================
router.get('/api/setup/progress', requirePermission('settings.view'), getSetupProgress);

// ====================================================================
// WORKFLOW DEFINITIONS — Automation rules per gym
// ====================================================================
router.get('/api/workflows', requirePermission('settings.view'), listWorkflows);
router.put('/api/workflows/:id', requirePermission('settings.manage'), updateWorkflow);
router.post('/api/workflows/:id/trigger', requirePermission('settings.manage'), triggerWorkflow);

// ====================================================================
// BILLING — Alias routes for billing engine (maps to finance endpoints)
// ====================================================================
router.get('/api/billing/transactions', requirePermission('payments.view'), listPayments);
router.get('/api/billing/metrics', requirePermission('finance.view'), getFinanceSummary);

// ====================================================================
// STITCH / TAILORING MODULE — Linked to Core Membership
//   - List/get orders are tenant-scoped (RLS on stitch_orders).
//   - Completing an order enforces the subscription guard and auto-creates
//     the POS order + financial income transaction + loyalty points.
// ====================================================================
router.get('/api/stitch', requirePermission('products.sell'), listStitchOrdersHandler);
router.get('/api/stitch/:id', requirePermission('products.sell'), getStitchOrderHandler);
router.post('/api/stitch/:id/complete', requirePermission('products.sell'), completeStitchOrderHandler);

// ====================================================================
// ROLES & PERMISSIONS: fixed capability matrix and activity log.
// ====================================================================
router.get('/api/roles', requirePermission('roles.view'), getRolesMatrix);
router.get('/api/audit/logs', requirePermission('audit.view'), listAuditLogs);

export default router;
