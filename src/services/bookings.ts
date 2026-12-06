import type {
  BookingsSearchResponse,
  ConfirmPaymentResponse,
  ForceOpenResponse,
  InitiateCollectionResponse,
  ManualOverrideResponse,
  PollCollectionResponse,
} from "@/types";
import { apiRequest } from "./api";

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
