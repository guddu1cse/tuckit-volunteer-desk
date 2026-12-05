import type { BookingsSearchResponse, ForceOpenResponse } from "@/types";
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
