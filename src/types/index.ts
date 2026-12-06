export interface AuthSession {
  adminId: string;
  username: string;
  name: string;
  email: string;
  role: string;
  scopeType: string;
  sessionToken: string;
  permissions: string[];
  expiresAt: string;
  message?: string;
}

export interface ActiveBooking {
  bookingId: string;
  status: string;
  startTime: string;
  endTime: string | null;
  expectedEndTime: string;
  durationMinutes: number;
  isOverdue: boolean;
  overdueMinutes: number;

  userId?: string;
  userName: string;
  userPhone: string;

  lockerId: string;
  lockerName: string;
  lockerSize: string;

  terminalId: string;
  terminalCode: string;
  siteName: string;
  city: string;
  state: string;
  terminalType?: string;

  amount: number;
  excessAmount: number;
  excessHourInMins?: number;
  balance: number;
  pendingBalance: number;
  amountWithGST: number;

  dateOfOpen: string;
  timeOfOpen: string;
  lockNo: number | null;
  passcode?: string;
  storedItem: string | null;
  bookingSource?: string;
}

export interface BookingsSearchResponse {
  totalActiveBookings: number;
  bookings: ActiveBooking[];
  page: number;
  size: number;
  totalPages: number;
  totalElements: number;
}

export interface ForceOpenResponse {
  success: boolean;
  terminalId?: string;
  lockerId?: string;
  status?: string;
  message: string;
}

export interface InitiateCollectionResponse {
  bookingId: string;
  paymentId?: string;
  razorpayOrderId?: string;
  paymentLink?: string;
  qrCode?: string;
  upiIntentUrl?: string;
  pickupType?: "COLLECT" | "MODIFY";
  tag?: string;
  originalAmount: number;
  discountAmount: number;
  finalAmount: number;
  discountType: string;
  discountValue: number;
  reusedExisting?: boolean;
  requiresPayment: boolean;
  lockerOpened: boolean;
  message?: string;
}

export interface PollCollectionResponse {
  bookingId: string;
  paymentId?: string;
  status: "PENDING" | "SUCCESS" | "FAILED";
  isPaid: boolean;
  lockerOpened: boolean;
  pickupType?: "COLLECT" | "MODIFY";
  tag?: string;
  amountPaid?: number;
  bookingStatus?: string;
  message?: string;
}

export interface ConfirmPaymentResponse {
  success?: boolean;
  status?: string;
  paymentId?: string;
  amount?: number;
  message?: string;
}

export interface ManualOverrideResponse {
  success: boolean;
  terminalId: string;
  lockerId: string;
  status: string;
  message: string;
}

export interface SiteSizeSummary {
  categoryId: string;
  size: string;
  categoryName: string;
  colorCode?: string;
  totalCount: number;
  availableCount: number;
}

export interface SiteTerminalSummary {
  terminalId: string;
  terminalCode: string;
  terminalType: string;
  totalLockers: number;
  availableLockers: number;
  sizes: SiteSizeSummary[];
}

export interface SiteTerminalsResponse {
  siteId: string;
  siteName: string;
  siteCode: string;
  totalConfiguredLockers: number;
  totalAvailableLockers: number;
  terminals: SiteTerminalSummary[];
}

export interface AdminLockerDetail {
  lockerId: string;
  lockerName: string;
  lockerNumber: number | null;
  categoryId: string | null;
  size: string | null;
  status: string;
  statusDescription?: string;
}

export interface AdminTerminalLockersResponse {
  terminalId: string;
  terminalCode: string;
  terminalType?: string;
  siteName?: string;
  lockers: AdminLockerDetail[];
}

export interface CategoryBreakdownItem {
  key: string;
  size: string;
  categoryName: string;
  colorCode?: string;
  total: number;
  occupied: number;
  available: number;
  other: number;
}

export interface TerminalBreakdownItem {
  terminalId: string;
  terminalCode: string;
  counterKey: string;
  total: number;
  occupied: number;
  available: number;
  other: number;
  categories: CategoryBreakdownItem[];
}

export interface CounterBreakdownItem {
  counterKey: string;
  label: string;
  total: number;
  occupied: number;
  available: number;
  other: number;
  categories: CategoryBreakdownItem[];
  terminals: TerminalBreakdownItem[];
}

export interface OccupiedLockerItem {
  lockerId: string;
  lockerName: string;
  lockerNumber: number | null;
  terminalId: string;
  terminalCode: string;
  counterKey: string;
  size: string;
  categoryName: string;
  status: string;
}

export interface SiteLockerSummaryData {
  total: number;
  occupied: number;
  available: number;
  other: number;
  counters: CounterBreakdownItem[];
  occupiedLockers: OccupiedLockerItem[];
  fetchedAt: number;
}
