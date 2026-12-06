import type {
  ActiveBooking,
  BookingsSearchResponse,
  ConfirmPaymentResponse,
  ForceOpenResponse,
  InitiateCollectionResponse,
  ManualOverrideResponse,
  PollCollectionResponse,
} from "@/types";
import type { PosQrPayload } from "@/utils/posQr";
import { ApiError, apiRequest } from "./api";

const INTERNAL_SITE_CODE = "EE2026";

function sanitizeLockerNumberForQuery(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9 _-]/g, "");
}

function buildLockerNameCandidates(raw: string): string[] {
  const safe = sanitizeLockerNumberForQuery(raw);
  if (!safe) return [];

  const stripped = safe.replace(/^locker[\s#-]*/i, "").trim();
  const candidates = new Set<string>([safe.toLowerCase()]);

  if (stripped) {
    const variants = new Set<string>([stripped]);
    if (/^\d+$/.test(stripped)) {
      variants.add(String(Number(stripped)));
      if (stripped.length < 2) {
        variants.add(stripped.padStart(2, "0"));
      }
    }

    for (const v of variants) {
      candidates.add(v.toLowerCase());
      candidates.add(`locker ${v}`.toLowerCase());
      candidates.add(`locker-${v}`.toLowerCase());
      candidates.add(`locker#${v}`.toLowerCase());
    }
  }

  return Array.from(candidates);
}

/**
 * Resolves an active booking by Locker Number (internally `locker_name`)
 * scoped to the configured site across all its terminals, then fetches
 * the full ActiveBooking payload via the standard search API.
 */
export async function searchActiveBookingByLockerNumber(
  lockerNumber: string,
): Promise<BookingsSearchResponse> {
  const candidates = buildLockerNameCandidates(lockerNumber);
  if (candidates.length === 0) {
    return {
      totalActiveBookings: 0,
      bookings: [],
      page: 0,
      size: 50,
      totalPages: 0,
      totalElements: 0,
    };
  }

  const candidateListSql = candidates.map((c) => `'${c}'`).join(", ");

  const sql = `
    SELECT u.phone_number, b.id AS booking_id
    FROM bookings b
    INNER JOIN users u ON b.user_id = u.id
    INNER JOIN lockers l ON b.locker_id = l.id
    INNER JOIN terminals t ON l.terminal_id = t.id
    INNER JOIN sites s ON t.site_id = s.id
    WHERE b.status NOT IN ('CANCELLED', 'COMPLETED', 'EXPIRED', 'PENDING_COMPLETION')
      AND LOWER(TRIM(l.locker_name)) IN (${candidateListSql})
      AND UPPER(TRIM(COALESCE(s.site_code, ''))) = '${INTERNAL_SITE_CODE}'
    ORDER BY b.created_at DESC
    LIMIT 1
  `.trim();

  const rows = await apiRequest<Array<Record<string, unknown>>>({
    method: "POST",
    path: "/api/v1/admin/super/query",
    body: sql,
    contentType: "text/plain",
  });

  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      totalActiveBookings: 0,
      bookings: [],
      page: 0,
      size: 50,
      totalPages: 0,
      totalElements: 0,
    };
  }

  const row = rows[0];
  if (row?.status === "ERROR" && row?.message) {
    throw new ApiError(String(row.message), 400, row);
  }

  const phoneKey = Object.keys(row).find(
    (k) => k.toLowerCase() === "phone_number",
  );
  const bookingIdKey = Object.keys(row).find(
    (k) => k.toLowerCase() === "booking_id",
  );

  const phoneNumber = phoneKey ? String(row[phoneKey] ?? "").trim() : "";
  const bookingId = bookingIdKey ? String(row[bookingIdKey] ?? "").trim() : "";

  if (!phoneNumber) {
    return {
      totalActiveBookings: 0,
      bookings: [],
      page: 0,
      size: 50,
      totalPages: 0,
      totalElements: 0,
    };
  }

  const candidateSet = new Set(candidates);
  const searchRes = await searchActiveBookingsByMobile(phoneNumber);
  const matched = (searchRes.bookings || []).filter((b) =>
    bookingId
      ? b.bookingId === bookingId
      : candidateSet.has((b.lockerName ?? "").trim().toLowerCase()),
  );

  return {
    ...searchRes,
    bookings: matched,
    totalActiveBookings: matched.length,
    totalElements: matched.length,
  };
}

/**
 * Fetches active bookings matching a visitor's mobile number.
 * Matches Tuckit Admin Dashboard's ACTIVE filter (`status=CONFIRMED`).
 */
export async function searchActiveBookingsByMobile(
  mobile: string,
): Promise<BookingsSearchResponse> {
  const params = new URLSearchParams({
    mobile: mobile.trim(),
    status: "CONFIRMED",
    page: "0",
    size: "50",
  });

  return apiRequest<BookingsSearchResponse>({
    method: "GET",
    path: `/api/v1/admin/bookings/search?${params.toString()}`,
  });
}

/**
 * Triggers the same Force Open Locker API used in Tuckit Admin Dashboard.
 */
export async function forceOpenLocker(params: {
  terminalId: string;
  lockerId: string;
  remark: string;
}): Promise<ForceOpenResponse> {
  return apiRequest<ForceOpenResponse>({
    method: "POST",
    path: "/api/v1/admin/lockers/force-open",
    body: {
      terminalId: params.terminalId,
      lockerId: params.lockerId,
      remark: params.remark,
    },
  });
}

/**
 * Admin-equivalent Retrieval / Collection flow:
 * - Unlocks immediately if no payment is due (`lockerOpened: true`).
 * - Generates/reuses Razorpay UPI QR + sends SMS payment link if dues apply.
 */
export async function initiateRetrieveCollection(params: {
  bookingId: string;
  remark: string;
}): Promise<InitiateCollectionResponse> {
  return apiRequest<InitiateCollectionResponse>({
    method: "POST",
    path: `/api/v1/admin/bookings/${params.bookingId}/collection-payment`,
    body: {
      pickupType: "COLLECT",
      discountType: "NONE",
      discountValue: 0,
      remark: params.remark,
    },
  });
}

/**
 * Polls collection payment status directly from Razorpay and opens locker once paid.
 */
export async function pollRetrievePaymentStatus(
  bookingId: string,
): Promise<PollCollectionResponse> {
  return apiRequest<PollCollectionResponse>({
    method: "POST",
    path: `/api/v1/admin/bookings/${bookingId}/poll-collection-payment?pickupType=COLLECT`,
    body: {},
  });
}

/**
 * Confirms manual/offline cash payment for a booking (same API as Admin Panel).
 */
export async function confirmManualPayment(params: {
  bookingId: string;
  remark: string;
}): Promise<ConfirmPaymentResponse> {
  return apiRequest<ConfirmPaymentResponse>({
    method: "POST",
    path: `/api/v1/admin/bookings/${params.bookingId}/confirm-payment`,
    body: {
      remark: params.remark,
    },
  });
}

/**
 * Triggers Manual Override with RETRIEVE request type (same API as Admin Panel).
 */
export async function manualOverrideRetrieve(params: {
  terminalId: string;
  lockerId: string;
  bookingId: string;
  mobileNumber: string;
  remark: string;
}): Promise<ManualOverrideResponse> {
  return apiRequest<ManualOverrideResponse>({
    method: "POST",
    path: "/api/v1/admin/lockers/manual-override",
    body: {
      terminalId: params.terminalId,
      lockerId: params.lockerId,
      bookingId: params.bookingId,
      mobileNumber: params.mobileNumber,
      requestType: "RETRIEVE",
      remark: params.remark,
    },
  });
}

interface UserDetailsSessionResponse {
  sessionToken?: string | null;
}

interface UserCollectResponse {
  requiresPayment: boolean;
}

/**
 * Fetches the visitor's active user Bearer sessionToken via public getUserDetails
 * using mobile number + passcode + terminalId (same flow as event-app Retrieve).
 */
export async function fetchUserSessionWithPasscode(params: {
  phoneNumber: string;
  passcode: string;
  terminalId: string;
}): Promise<string | null> {
  const formattedPhone = params.phoneNumber.trim().replace(/^\+/, "");
  const query = new URLSearchParams({
    phoneNumber: formattedPhone,
    passcode: params.passcode.trim(),
    terminalId: params.terminalId,
    filterParams: "sessionToken",
  });

  const res = await apiRequest<UserDetailsSessionResponse>({
    method: "GET",
    path: `/api/v1/bookings/getUserDetails?${query.toString()}`,
    omitAdminToken: true,
    skipUnauthorizedHandler: true,
  });

  return res?.sessionToken || null;
}

/**
 * Initiates user collection (/api/v1/bookings/collect) with user Bearer token.
 * - Unlocks immediately if no payment is due (`requiresPayment: false`).
 * - Creates/updates PENDING COLLECTION_PAYMENT record when payment is required.
 */
async function initiateUserCollect(params: {
  bookingId: string;
  passcode: string;
  userToken: string;
}): Promise<UserCollectResponse> {
  return apiRequest<UserCollectResponse>({
    method: "POST",
    path: "/api/v1/bookings/collect",
    body: {
      bookingId: params.bookingId,
      passcode: params.passcode,
      requestBy: "web",
    },
    bearerToken: params.userToken,
    skipUnauthorizedHandler: true,
  });
}

/**
 * Calls POST /api/v1/bookings/payment/pos/confirm with user Bearer token.
 * Marks the booking's PENDING payment SUCCESS as POS and triggers locker open.
 */
async function confirmUserPosPayment(params: {
  transactionId: string;
  bookingId: string;
  lockerId: string;
  amount: number;
  userToken: string;
}): Promise<void> {
  await apiRequest({
    method: "POST",
    path: "/api/v1/bookings/payment/pos/confirm",
    body: {
      transactionId: params.transactionId,
      bookingId: params.bookingId,
      lockerId: params.lockerId,
      amount: params.amount,
    },
    bearerToken: params.userToken,
    skipUnauthorizedHandler: true,
  });
}

/**
 * Orchestrates POS QR payment confirmation + locker open reliably:
 * 1. Uses visitor mobile + passcode -> getUserDetails -> user Bearer sessionToken.
 * 2. Calls /api/v1/bookings/collect to ensure PENDING payment exists (or open if ₹0 due).
 * 3. Calls /api/v1/bookings/payment/pos/confirm to mark POS payment SUCCESS & open locker.
 * 4. If user sessionToken is unavailable (e.g. terminal-only booking without user session
 *    or STORE_PAYMENT_PENDING), falls back cleanly to Admin confirm-payment + manual-override.
 */
export async function processPosQrAndOpenLocker(params: {
  booking: ActiveBooking;
  passcode: string;
  qr: PosQrPayload;
  prefetchedUserToken?: string | null;
}): Promise<string> {
  const { booking, passcode, qr, prefetchedUserToken } = params;
  const applicableAmount = Number(booking.pendingBalance || 0);
  const remark = `POS QR Payment | TXN_ID: ${qr.txnId} | BAND_ID: ${qr.bandId || "N/A"} | AMOUNT: ₹${qr.amount.toFixed(2)} | MOBILE: ${qr.mobileNo || "N/A"}`;

  let userToken = prefetchedUserToken ?? null;
  if (!userToken && booking.status !== "STORE_PAYMENT_PENDING") {
    try {
      userToken = await fetchUserSessionWithPasscode({
        phoneNumber: booking.userPhone,
        passcode,
        terminalId: booking.terminalId,
      });
    } catch {
      userToken = null;
    }
  }

  if (userToken) {
    try {
      if (booking.status !== "STORE_PAYMENT_PENDING") {
        const collectRes = await initiateUserCollect({
          bookingId: booking.bookingId,
          passcode,
          userToken,
        });

        if (!collectRes.requiresPayment) {
          return `Locker ${booking.lockerName} unlocked for retrieval!`;
        }
      }

      await confirmUserPosPayment({
        transactionId: qr.txnId,
        bookingId: booking.bookingId,
        lockerId: booking.lockerId,
        amount: qr.amount,
        userToken,
      });

      return `POS payment confirmed (TXN ${qr.txnId}) & Locker ${booking.lockerName} opened!`;
    } catch (err) {
      // Surface genuine POS validation / duplicate TXN errors instead of bypassing them.
      if (err instanceof ApiError && (err.status === 400 || err.status === 409)) {
        throw err;
      }
      // For 401/expired user session or missing session state, fall back to Admin APIs below.
    }
  }

  if (applicableAmount > 0) {
    const payRes = await confirmManualPayment({
      bookingId: booking.bookingId,
      remark,
    });
    if (payRes.success === false) {
      throw new Error(payRes.message || "Failed to confirm POS payment");
    }
  }

  const overrideRes = await manualOverrideRetrieve({
    terminalId: booking.terminalId,
    lockerId: booking.lockerId,
    bookingId: booking.bookingId,
    mobileNumber: booking.userPhone,
    remark,
  });

  return (
    overrideRes?.message ||
    `POS QR verified (TXN ${qr.txnId}) & Locker ${booking.lockerName} opened!`
  );
}
