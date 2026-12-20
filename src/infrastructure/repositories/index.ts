import { DrizzleAttendanceRepository } from "./drizzle-attendance-repository";
import { DrizzleAuditRepository } from "./drizzle-audit-repository";
import { DrizzleCashShiftRepository } from "./drizzle-cash-shift-repository";
import { DrizzleCategoryRepository } from "./drizzle-category-repository";
import { DrizzleCounterRepository } from "./drizzle-counter-repository";
import { DrizzleDailyCountRepository } from "./drizzle-daily-count-repository";
import { DrizzleDiscountPolicyRepository } from "./drizzle-discount-policy-repository";
import { DrizzleInventoryRepository } from "./drizzle-inventory-repository";
import { DrizzleLocationRepository } from "./drizzle-location-repository";
import { DrizzleNotificationRepository } from "./drizzle-notification-repository";
import { DrizzlePresentationRepository } from "./drizzle-presentation-repository";
import { DrizzleProductRepository } from "./drizzle-product-repository";
import { DrizzlePromoDiscountRepository } from "./drizzle-promo-discount-repository";
import { DrizzleReceivingRepository } from "./drizzle-receiving-repository";
import {
  DrizzleEInvoicingSettingsRepository,
  DrizzleSaleDocumentNoteRepository,
} from "./drizzle-e-invoicing-repositories";
import { DrizzleSaleDocumentRepository } from "./drizzle-sale-document-repository";
import { DrizzleSaleRepository } from "./drizzle-sale-repository";
import { DrizzleSalesAnalyticsRepository } from "./drizzle-sales-analytics-repository";
import { DrizzleSalesGoalRepository } from "./drizzle-sales-goal-repository";
import { DrizzleSupplierRepository } from "./drizzle-supplier-repository";
import { DrizzleUserRepository } from "./drizzle-user-repository";
import { DrizzleWorkerRepository } from "./drizzle-worker-repository";
import { DrizzleWorkScheduleRepository } from "./drizzle-work-schedule-repository";
import { DrizzleWorkShiftRepository } from "./drizzle-work-shift-repository";
import { SampleSalesAnalyticsRepository } from "./sample-sales-analytics-repository";

export const attendanceRepository = new DrizzleAttendanceRepository();
export const auditRepository = new DrizzleAuditRepository();
export const cashShiftRepository = new DrizzleCashShiftRepository();
export const categoryRepository = new DrizzleCategoryRepository();
export const counterRepository = new DrizzleCounterRepository();
export const dailyCountRepository = new DrizzleDailyCountRepository();
export const discountPolicyRepository = new DrizzleDiscountPolicyRepository();
export const inventoryRepository = new DrizzleInventoryRepository();
export const locationRepository = new DrizzleLocationRepository();
export const notificationRepository = new DrizzleNotificationRepository();
export const presentationRepository = new DrizzlePresentationRepository();
export const productRepository = new DrizzleProductRepository();
export const promoDiscountRepository = new DrizzlePromoDiscountRepository();
export const receivingRepository = new DrizzleReceivingRepository();
export const saleRepository = new DrizzleSaleRepository();
export const saleDocumentRepository = new DrizzleSaleDocumentRepository();
export const saleDocumentNoteRepository = new DrizzleSaleDocumentNoteRepository();
export const eInvoicingSettingsRepository = new DrizzleEInvoicingSettingsRepository();
export const salesAnalyticsRepository = new DrizzleSalesAnalyticsRepository();
export const salesGoalRepository = new DrizzleSalesGoalRepository();
// Example data for the dashboard before the store has real sales.
export const sampleSalesAnalyticsRepository = new SampleSalesAnalyticsRepository();
export const supplierRepository = new DrizzleSupplierRepository();
export const userRepository = new DrizzleUserRepository();
export const workerRepository = new DrizzleWorkerRepository();
export const workScheduleRepository = new DrizzleWorkScheduleRepository();
export const workShiftRepository = new DrizzleWorkShiftRepository();
