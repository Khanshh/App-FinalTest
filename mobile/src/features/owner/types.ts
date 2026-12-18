export type ApplicationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface OwnerApplication {
  id: string;
  applicationCode: string;
  applicantName: string;
  venueName: string;
  hourlyPriceVnd: string;
  address: string;
  contactPhone: string | null;
  attachments: string[];
  status: ApplicationStatus;
  rejectionReason: string | null;
  createdVenueId: string | null;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
}

export interface OwnerApplicationPayload {
  applicantName: string;
  venueName: string;
  hourlyPriceVnd: string;
  address: string;
  contactPhone?: string;
  attachments: string[];
}

export interface OwnerVenueSummary {
  id: string;
  name: string;
  address: string;
  district: string;
  contactPhone: string;
  courtCount: number;
  activeCourtCount: number;
  isActive: boolean;
  openingHour: number;
  closingHour: number;
}

export interface OwnerCourt {
  id: string;
  venueId: string;
  name: string;
  courtCategory: string;
  description: string | null;
  hourlyPriceVnd: string;
  openingHour: number;
  closingHour: number;
  isActive: boolean;
  imageUrls: string[];
  updatedAt: string;
}

export interface OwnerScheduleSlot {
  time: string;
  endTime: string;
  status: 'AVAILABLE' | 'BOOKED';
  priceVnd: string;
  bookingId: string | null;
  bookingCode: string | null;
  customerShortName: string | null;
  customerName: string | null;
}

export interface OwnerDailyStats {
  bookingsCount: number;
  averageRevenueVnd: string;
  occupancyPercent: number;
}

export interface OwnerVenueSchedule {
  venue: OwnerVenueSummary;
  date: string;
  selectedCourtId: string | null;
  courts: OwnerCourt[];
  stats: OwnerDailyStats;
  slots: OwnerScheduleSlot[];
}

export interface OwnerVenuesOverview {
  venues: OwnerVenueSummary[];
  totalBookingsCount: number;
  totalRevenueVnd: string;
  occupancyPercent: number | null;
}

export interface OwnerCourtCreatePayload {
  name: string;
  courtCategory: string;
  description?: string;
  hourlyPriceVnd: string;
  openingHour: number;
  closingHour: number;
  isActive: boolean;
  imageUrls: string[];
}

export interface BookingTimelineEvent {
  key: string;
  label: string;
  timestamp: string | null;
}

export interface OwnerBookingDetail {
  id: string;
  bookingCode: string;
  status: 'CONFIRMED' | 'PENDING' | 'CANCELLED' | 'COMPLETED';
  paymentStatus: 'PAID' | 'PENDING' | 'REFUNDED' | 'UNKNOWN';
  customerName: string;
  customerPhone: string;
  venueId: string;
  venueName: string;
  courtId: string;
  courtName: string;
  courtCategory: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  playerCount: number | null;
  totalPriceVnd: string | null;
  customerNote: string | null;
  timeline: BookingTimelineEvent[];
}
