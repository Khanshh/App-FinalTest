export type AppLanguage = 'vi' | 'en' | 'ja' | 'ko';
export type AccountRoleView = 'CUSTOMER' | 'OWNER';
export type Gender = 'MALE' | 'FEMALE' | 'OTHER';
export type DiscountType = 'PERCENT' | 'FIXED';
export type PromotionStatus = 'ACTIVE' | 'UPCOMING' | 'ENDED' | 'DRAFT';
export type SupportCategory = 'BOOKING' | 'COURT_ISSUE' | 'PAYMENT' | 'OTHER';
export type PermissionState = 'granted' | 'denied' | 'undetermined';

export interface UserProfile {
  userId: string;
  email: string;
  fullName: string;
  phone: string;
  phoneVerified: boolean;
  avatarUrl: string | null;
  dateOfBirth: string;
  area: string;
  gender: Gender;
  roles: string[];
  isOwner: boolean;
}

export interface AccountStats {
  bookingsCount: number;
  playHours: number;
  favoriteVenues: number;
  ownerBookingsCount: number;
  ownerRevenueLabel: string;
  occupancyPercent: number;
  ownerVenueSummary: string;
}

export interface OwnerPaymentQr {
  id: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  qrImageUrl: string | null;
  isDefault: boolean;
  updatedAt: string;
}

export interface OwnerPromotion {
  id: string;
  title: string;
  description: string;
  discountType: DiscountType;
  discountValue: string;
  minOrderVnd: string;
  venueName: string;
  courtScope: string;
  timeWindow: string;
  totalQuantity: number;
  usedCount: number;
  perCustomerLimit: number;
  startDate: string;
  endDate: string;
  status: PromotionStatus;
  updatedAt: string;
}

export interface SupportTicket {
  id: string;
  category: SupportCategory;
  subject: string;
  message: string;
  contactPhone: string;
  status: string;
  createdAt: string;
}

export interface PersistedPreferences {
  language: AppLanguage;
  themeMode: 'light' | 'dark';
  notificationsEnabled: boolean;
  dateFormat: string;
  currency: string;
  timezone: string;
}
