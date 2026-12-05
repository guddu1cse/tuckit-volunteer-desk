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
