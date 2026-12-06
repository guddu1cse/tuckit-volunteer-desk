import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  Hash,
  IndianRupee,
  LayoutGrid,
  Loader2,
  LockOpen,
  LogOut,
  MapPin,
  PackageCheck,
  Phone,
  RefreshCw,
  ScanLine,
  Search,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import tLogo from "@/assets/tuckit-t-logo.svg";
import ActionPasscodeModal, {
  type VolunteerActionType,
} from "@/components/ActionPasscodeModal";
import LockerSummaryView from "@/components/LockerSummaryView";
import PosQrPaymentModal from "@/components/PosQrPaymentModal";
import RetrievePaymentModal from "@/components/RetrievePaymentModal";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/services/api";
import {
  confirmManualPayment,
  forceOpenLocker,
  initiateRetrieveCollection,
  manualOverrideRetrieve,
  searchActiveBookingByLockerNumber,
  searchActiveBookingsByMobile,
} from "@/services/bookings";
import type { ActiveBooking, InitiateCollectionResponse } from "@/types";
import { formatISTDateTime, formatMinutes } from "@/utils/dateUtils";

function getStatusBadge(booking: ActiveBooking) {
  if (booking.isOverdue) {
    return {
      label: `Overdue • ${formatMinutes(booking.overdueMinutes)}`,
      className: "bg-red-50 text-red-700 border-red-200",
    };
  }

  switch (booking.status) {
    case "STORE_PAYMENT_PENDING":
      return {
        label: "Payment Pending",
        className: "bg-amber-50 text-amber-700 border-amber-200",
      };
    case "COLLECT_PAYMENT_PENDING":
      return {
        label: "Collect Pending",
        className: "bg-amber-50 text-amber-700 border-amber-200",
      };
    default:
      return {
        label: "Active",
        className: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
  }
}

export default function VolunteerDeskPage() {
  const { session, logout, hasPermission } = useAuth();

  const [activeView, setActiveView] = useState<"desk" | "summary">("desk");
  const [mobileInput, setMobileInput] = useState("");
  const [lockerInput, setLockerInput] = useState("");
  const [lastQuery, setLastQuery] = useState<{
    mode: "mobile" | "locker";
    value: string;
  } | null>(null);
  const [bookings, setBookings] = useState<ActiveBooking[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [loggingOut, setLoggingOut] = useState(false);
  const [actionModal, setActionModal] = useState<{
    booking: ActiveBooking;
    type: VolunteerActionType;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const [retrievePaymentModal, setRetrievePaymentModal] = useState<{
    booking: ActiveBooking;
    paymentData: InitiateCollectionResponse;
  } | null>(null);

  const [posQrBooking, setPosQrBooking] = useState<ActiveBooking | null>(null);

  const [recentActionMessages, setRecentActionMessages] = useState<
    Record<string, string>
  >({});

  const requestCounterRef = useRef(0);
  const debounceTimerRef = useRef<number | null>(null);
  const skipNextDebounceRef = useRef(false);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const lockerInputRef = useRef<HTMLInputElement>(null);

  const canSearchBookings = hasPermission("PAGE:BOOKINGS");
  const canForceOpen = hasPermission("ACTION:LOCKER_FORCE_OPEN");
  const canConfirmPayment = hasPermission("ACTION:PAYMENT_CONFIRM");

  const runSearch = async (mode: "mobile" | "locker", rawValue: string) => {
    const clean =
      mode === "mobile"
        ? rawValue.replace(/\D/g, "").slice(0, 10)
        : rawValue.trim().replace(/[^a-zA-Z0-9 _-]/g, "");

    if (!clean) {
      setBookings([]);
      setHasSearched(false);
      setLastQuery(null);
      setSearchError(null);
      return;
    }

    const requestId = ++requestCounterRef.current;
    setLoading(true);
    setSearchError(null);
    setLastQuery({ mode, value: clean });

    try {
      const data =
        mode === "mobile"
          ? await searchActiveBookingsByMobile(clean)
          : await searchActiveBookingByLockerNumber(clean);
      if (requestId !== requestCounterRef.current) return;
      setBookings(data.bookings || []);
      setHasSearched(true);
    } catch (err) {
      if (requestId !== requestCounterRef.current) return;
      const msg =
        err instanceof ApiError
          ? err.message
          : "Failed to fetch active bookings. Please try again.";
      setSearchError(msg);
      setBookings([]);
      setHasSearched(true);
      toast.error(msg);
    } finally {
      if (requestId === requestCounterRef.current) {
        setLoading(false);
      }
    }
  };

  const refreshLastSearch = () => {
    if (lastQuery) {
      void runSearch(lastQuery.mode, lastQuery.value);
    }
  };

  // Auto-search with a 1s debounce (5+ digits for Mobile, 1+ chars for Locker Number)
  useEffect(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    if (skipNextDebounceRef.current) {
      skipNextDebounceRef.current = false;
      return;
    }

    const trimmedLocker = lockerInput.trim();

    if (mobileInput.length === 0 && trimmedLocker.length === 0) {
      requestCounterRef.current++;
      setBookings([]);
      setHasSearched(false);
      setLastQuery(null);
      setSearchError(null);
      setLoading(false);
      return;
    }

    if (mobileInput.length >= 5) {
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        void runSearch("mobile", mobileInput);
      }, 1000);
    } else if (trimmedLocker.length >= 1) {
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        void runSearch("locker", trimmedLocker);
      }, 1000);
    }

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [mobileInput, lockerInput]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (mobileInput.trim()) {
      void runSearch("mobile", mobileInput);
      return;
    }
    if (lockerInput.trim()) {
      void runSearch("locker", lockerInput);
      return;
    }
    toast.error("Enter a mobile number or locker number");
    mobileInputRef.current?.focus();
  };

  const handleClearMobile = () => {
    setMobileInput("");
    setBookings([]);
    setHasSearched(false);
    setLastQuery(null);
    setSearchError(null);
    mobileInputRef.current?.focus();
  };

  const handleClearLocker = () => {
    setLockerInput("");
    setBookings([]);
    setHasSearched(false);
    setLastQuery(null);
    setSearchError(null);
    lockerInputRef.current?.focus();
  };

  const handleConfirmAction = async (
    booking: ActiveBooking,
    actionType: VolunteerActionType,
    remark: string,
  ) => {
    setActionLoading(true);
    try {
      if (actionType === "FORCE_OPEN") {
        const res = await forceOpenLocker({
          terminalId: booking.terminalId,
          lockerId: booking.lockerId,
          remark,
        });
        const msg =
          res?.message || `Force open sent for locker ${booking.lockerName}`;
        toast.success(msg);
        setRecentActionMessages((prev) => ({
          ...prev,
          [booking.bookingId]: msg,
        }));
        setActionModal(null);
        refreshLastSearch();
        return;
      }

      if (actionType === "RETRIEVE") {
        const res = await initiateRetrieveCollection({
          bookingId: booking.bookingId,
          remark,
        });

        setActionModal(null);

        if (res.lockerOpened || !res.requiresPayment) {
          const msg =
            res.message ||
            `Locker ${booking.lockerName} unlocked for retrieval.`;
          toast.success(msg);
          setRecentActionMessages((prev) => ({
            ...prev,
            [booking.bookingId]: msg,
          }));
          refreshLastSearch();
        } else {
          toast.success("Payment QR generated & payment link sent via SMS.");
          setRetrievePaymentModal({
            booking,
            paymentData: res,
          });
        }
        return;
      }

      if (actionType === "MARK_PAID_AND_OPEN") {
        // Step 1: Confirm payment via Admin Confirm Payment API
        const payRes = await confirmManualPayment({
          bookingId: booking.bookingId,
          remark,
        });

        if (payRes.success === false) {
          throw new Error(payRes.message || "Failed to confirm cash payment");
        }

        // Step 2: Trigger Manual Override (RETRIEVE)
        try {
          const overrideRes = await manualOverrideRetrieve({
            terminalId: booking.terminalId,
            lockerId: booking.lockerId,
            bookingId: booking.bookingId,
            mobileNumber: booking.userPhone,
            remark,
          });
          const msg =
            overrideRes?.message ||
            `Cash payment confirmed & Locker ${booking.lockerName} opened for retrieval.`;
          toast.success(msg);
          setRecentActionMessages((prev) => ({
            ...prev,
            [booking.bookingId]: msg,
          }));
        } catch (overrideErr) {
          const overrideMsg =
            overrideErr instanceof ApiError
              ? overrideErr.message
              : "Manual override failed";
          toast.error(
            `Payment confirmed, but retrieve override failed: ${overrideMsg}`,
          );
          setRecentActionMessages((prev) => ({
            ...prev,
            [booking.bookingId]:
              "Cash payment confirmed. Use Force Open if locker did not open.",
          }));
        }

        setActionModal(null);
        refreshLastSearch();
      }
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Action failed. Please try again.";
      toast.error(msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSelectOccupiedLocker = (lockerName: string) => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    skipNextDebounceRef.current = true;
    setMobileInput("");
    setLockerInput(lockerName);
    setActiveView("desk");
    void runSearch("locker", lockerName);
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      toast.success("Logged out");
    } finally {
      setLoggingOut(false);
    }
  };

  const missingPermissions: string[] = [];
  if (!canSearchBookings) missingPermissions.push("booking search");
  if (!canForceOpen) missingPermissions.push("locker open/override");
  if (!canConfirmPayment) missingPermissions.push("payment confirmation");

  return (
    <div className="min-h-[100dvh] bg-slate-50 flex flex-col">
      {/* Sticky Mobile-First Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 safe-top">
        <div className="max-w-2xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={tLogo}
              alt="Tuckit"
              className="h-8 w-8 rounded-lg shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-900 text-base truncate">
                  Volunteer Desk
                </span>
                <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 text-[10px] font-bold uppercase tracking-wide shrink-0">
                  Staging
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate">
                {session?.name || session?.username}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                setActiveView((prev) =>
                  prev === "summary" ? "desk" : "summary",
                )
              }
              aria-pressed={activeView === "summary"}
              className={`h-10 px-2.5 sm:px-3.5 rounded-xl border font-semibold text-sm inline-flex items-center gap-1.5 shrink-0 transition ${
                activeView === "summary"
                  ? "bg-orange-500 border-orange-500 text-white shadow-sm"
                  : "border-slate-200 bg-white hover:bg-orange-50 hover:border-orange-200 hover:text-orange-700 text-slate-700"
              }`}
            >
              <LayoutGrid className="h-4 w-4 shrink-0" />
              <span className="sm:hidden">Summary</span>
              <span className="hidden sm:inline">Locker Summary</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="h-10 px-3 sm:px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-600 active:bg-red-100 text-slate-700 font-semibold text-sm inline-flex items-center gap-1.5 shrink-0 transition disabled:opacity-50"
            >
              {loggingOut ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-2xl mx-auto px-4 py-5 pb-10 space-y-5 safe-bottom">
        {activeView === "summary" ? (
          <LockerSummaryView
            onBackToDesk={() => setActiveView("desk")}
            onSelectOccupiedLocker={handleSelectOccupiedLocker}
          />
        ) : (
          <>
        {missingPermissions.length > 0 && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-amber-900">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold">Limited Account Permissions</p>
              <p className="text-amber-800 mt-0.5">
                Your account may lack permission for{" "}
                {missingPermissions.join(", ")}.
              </p>
            </div>
          </div>
        )}

        {/* Lookup Card: Mobile Number or Locker Number */}
        <section className="bg-white rounded-2xl shadow-soft border border-slate-200/90 p-4 sm:p-5">
          <form onSubmit={handleSearchSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Mobile Number Input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="visitor-mobile"
                    className="text-sm font-bold text-slate-800"
                  >
                    Mobile Number
                  </label>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {mobileInput.length}/10
                  </span>
                </div>

                <div className="relative">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400 pointer-events-none" />
                  <input
                    ref={mobileInputRef}
                    id="visitor-mobile"
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    enterKeyHint="search"
                    autoComplete="tel-national"
                    maxLength={10}
                    autoFocus
                    value={mobileInput}
                    onChange={(e) => {
                      const digits = e.target.value
                        .replace(/\D/g, "")
                        .slice(0, 10);
                      setMobileInput(digits);
                      if (digits) setLockerInput("");
                    }}
                    placeholder="5+ digits mobile no."
                    className="w-full h-12 py-3 pl-11 pr-11 rounded-xl border border-slate-300 bg-slate-50/60 text-slate-900 font-semibold tracking-wide tabular-nums placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:bg-white focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 transition"
                  />
                  {mobileInput && (
                    <button
                      type="button"
                      onClick={handleClearMobile}
                      aria-label="Clear mobile number"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Locker Number Input (queries locker_name internally) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="locker-number"
                    className="text-sm font-bold text-slate-800"
                  >
                    Locker Number
                  </label>
                  <span className="text-xs text-slate-400">Active only</span>
                </div>

                <div className="relative">
                  <Hash className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400 pointer-events-none" />
                  <input
                    ref={lockerInputRef}
                    id="locker-number"
                    type="text"
                    inputMode="text"
                    enterKeyHint="search"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={20}
                    value={lockerInput}
                    onChange={(e) => {
                      const cleaned = e.target.value
                        .replace(/[^a-zA-Z0-9 _-]/g, "")
                        .slice(0, 20);
                      setLockerInput(cleaned);
                      if (cleaned.trim()) setMobileInput("");
                    }}
                    placeholder="e.g. 144"
                    className="w-full h-12 py-3 pl-11 pr-11 rounded-xl border border-slate-300 bg-slate-50/60 text-slate-900 font-semibold tracking-wide placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:bg-white focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 transition"
                  />
                  {lockerInput && (
                    <button
                      type="button"
                      onClick={handleClearLocker}
                      aria-label="Clear locker number"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || (!mobileInput.trim() && !lockerInput.trim())}
              className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 active:bg-slate-950 disabled:opacity-45 disabled:pointer-events-none text-white font-semibold text-base flex items-center justify-center gap-2 transition"
            >
              {loading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Searching Active Bookings...
                </>
              ) : (
                <>
                  <Search className="h-5 w-5" />
                  Find Active Bookings
                </>
              )}
            </button>
          </form>
        </section>

        {/* Results Section */}
        {loading && (
          <div className="space-y-3" aria-busy="true">
            {[1, 2].map((item) => (
              <div
                key={item}
                className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 animate-pulse"
              >
                <div className="flex justify-between items-center">
                  <div className="h-6 w-28 bg-slate-200 rounded-lg" />
                  <div className="h-6 w-20 bg-slate-200 rounded-full" />
                </div>
                <div className="h-4 w-3/4 bg-slate-100 rounded" />
                <div className="h-4 w-1/2 bg-slate-100 rounded" />
                <div className="h-12 w-full bg-slate-200 rounded-xl" />
              </div>
            ))}
          </div>
        )}

        {!loading && !hasSearched && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-5 py-10 text-center">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-orange-50 text-orange-500 flex items-center justify-center mb-3">
              <Search className="h-6 w-6" />
            </div>
            <h2 className="text-base font-bold text-slate-800">
              Search by Mobile or Locker Number
            </h2>
            <p className="text-sm text-slate-500 mt-1 max-w-xs mx-auto">
              Enter a visitor&apos;s mobile number or locker number to view
              active bookings and open lockers.
            </p>
          </div>
        )}

        {!loading && hasSearched && searchError && (
          <div className="rounded-2xl bg-red-50 border border-red-200 p-5 text-center space-y-3">
            <p className="text-sm font-semibold text-red-800">{searchError}</p>
            <button
              type="button"
              onClick={refreshLastSearch}
              className="h-10 px-4 rounded-xl bg-white border border-red-200 text-red-700 font-semibold text-sm inline-flex items-center gap-1.5 hover:bg-red-100/50"
            >
              <RefreshCw className="h-4 w-4" />
              Retry Search
            </button>
          </div>
        )}

        {!loading && hasSearched && !searchError && bookings.length === 0 && (
          <div className="rounded-2xl bg-white border border-slate-200 px-5 py-10 text-center space-y-2 shadow-soft">
            <p className="text-base font-bold text-slate-800">
              No active bookings found
            </p>
            <p className="text-sm text-slate-500">
              No active locker bookings match{" "}
              <span className="font-semibold text-slate-700 tabular-nums">
                {lastQuery?.mode === "locker"
                  ? `Locker ${lastQuery.value}`
                  : lastQuery?.value}
              </span>
              .
            </p>
          </div>
        )}

        {!loading && hasSearched && !searchError && bookings.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <p className="text-sm font-bold text-slate-700">
                {bookings.length} Active{" "}
                {bookings.length === 1 ? "Booking" : "Bookings"} for{" "}
                <span className="tabular-nums text-slate-900">
                  {lastQuery?.mode === "locker"
                    ? `Locker ${lastQuery.value}`
                    : lastQuery?.value}
                </span>
              </p>
              <button
                type="button"
                onClick={refreshLastSearch}
                className="h-9 px-3 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200/70 active:bg-slate-200 inline-flex items-center gap-1.5 transition"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>

            <div className="space-y-3">
              {bookings.map((booking) => {
                const badge = getStatusBadge(booking);
                const actionMsg = recentActionMessages[booking.bookingId];
                const excessAmount = Number(booking.excessAmount || 0);
                const pendingBalance = Number(booking.pendingBalance || 0);
                const excessMins = Number(booking.excessHourInMins || 0);
                const hasDues = pendingBalance > 0 || excessAmount > 0;

                return (
                  <article
                    key={booking.bookingId}
                    className="bg-white rounded-2xl border border-slate-200 shadow-soft p-4 space-y-3.5"
                  >
                    {/* Top Header: Locker + Status */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 text-lg font-extrabold text-slate-900">
                            {/^locker\b/i.test(booking.lockerName || "")
                              ? booking.lockerName
                              : `Locker ${booking.lockerName}`}
                          </span>
                          {booking.lockNo !== null &&
                            booking.lockNo !== undefined && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-bold tabular-nums">
                                #{booking.lockNo}
                              </span>
                            )}
                          {booking.lockerSize && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs font-semibold uppercase">
                              {booking.lockerSize}
                            </span>
                          )}
                        </div>
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    {/* Booking Details */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm bg-slate-50/90 rounded-xl p-3 border border-slate-100">
                      <div className="flex items-center gap-2 min-w-0">
                        <User className="h-4 w-4 text-slate-400 shrink-0" />
                        <span className="font-semibold text-slate-800 truncate">
                          {booking.userName || "Visitor"}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 min-w-0">
                        <Phone className="h-4 w-4 text-slate-400 shrink-0" />
                        <span className="font-semibold text-slate-700 tabular-nums truncate">
                          {booking.userPhone}
                        </span>
                      </div>

                      <div className="flex items-start gap-2 min-w-0 sm:col-span-2">
                        <MapPin className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                        <span className="text-slate-600 leading-snug">
                          <span className="font-semibold text-slate-800">
                            {booking.siteName || "Site"}
                          </span>{" "}
                          • {booking.terminalCode}
                          {booking.city ? ` (${booking.city})` : ""}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 min-w-0 sm:col-span-2 text-xs text-slate-500">
                        <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span>
                          Opened:{" "}
                          <strong className="text-slate-700">
                            {formatISTDateTime(
                              booking.dateOfOpen || booking.startTime,
                            )}
                          </strong>
                          {booking.expectedEndTime && (
                            <>
                              {" "}
                              • Due:{" "}
                              <strong className="text-slate-700">
                                {formatISTDateTime(booking.expectedEndTime)}
                              </strong>
                            </>
                          )}
                        </span>
                      </div>
                    </div>

                    {/* Applicable Excess Amount & Pending Dues */}
                    {hasDues ? (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                            <IndianRupee className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                            <span>
                              Applicable Excess
                              {excessMins > 0
                                ? ` (${formatMinutes(excessMins)})`
                                : ""}
                            </span>
                          </span>
                          <span className="text-sm font-bold text-amber-900 tabular-nums">
                            ₹{excessAmount.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-amber-200/70">
                          <span className="text-xs font-bold text-amber-950">
                            Pending Balance (incl. GST)
                          </span>
                          <span className="text-base font-extrabold text-amber-950 tabular-nums">
                            ₹{pendingBalance.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-500">
                          Applicable Excess Amount
                        </span>
                        <span className="font-bold text-emerald-700 tabular-nums">
                          ₹0.00 (No Dues)
                        </span>
                      </div>
                    )}

                    {actionMsg && (
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-800 flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>{actionMsg}</span>
                      </div>
                    )}

                    {/* Action Buttons */}
                    <div className="space-y-2.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setActionModal({ booking, type: "RETRIEVE" })
                        }
                        className="w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-sm sm:text-base shadow-sm flex items-center justify-center gap-2 transition"
                      >
                        <PackageCheck className="h-5 w-5" />
                        <span>Retrieve Booking</span>
                      </button>

                      <div
                        className={`grid gap-2.5 ${
                          pendingBalance > 0
                            ? "grid-cols-1 sm:grid-cols-2"
                            : "grid-cols-1"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setPosQrBooking(booking)}
                          className="w-full h-12 rounded-xl bg-violet-600 hover:bg-violet-700 active:bg-violet-800 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 px-3 transition"
                        >
                          <ScanLine className="h-4 w-4 shrink-0" />
                          <span>POS QR Payment</span>
                        </button>

                        {pendingBalance > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setActionModal({
                                booking,
                                type: "MARK_PAID_AND_OPEN",
                              })
                            }
                            className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 px-3 transition"
                          >
                            <Banknote className="h-4 w-4 shrink-0" />
                            <span>
                              Cash Paid (₹{pendingBalance.toFixed(2)})
                            </span>
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setActionModal({ booking, type: "FORCE_OPEN" })
                        }
                        className="w-full h-11 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition"
                      >
                        <LockOpen className="h-4 w-4" />
                        <span>Force Open Locker</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
          </>
        )}
      </main>

      <ActionPasscodeModal
        booking={actionModal?.booking ?? null}
        actionType={actionModal?.type ?? null}
        loading={actionLoading}
        onClose={() => !actionLoading && setActionModal(null)}
        onConfirm={handleConfirmAction}
      />

      <RetrievePaymentModal
        booking={retrievePaymentModal?.booking ?? null}
        paymentData={retrievePaymentModal?.paymentData ?? null}
        onClose={() => setRetrievePaymentModal(null)}
        onPaymentCompleted={(msg) => {
          if (retrievePaymentModal?.booking) {
            const bId = retrievePaymentModal.booking.bookingId;
            setRecentActionMessages((prev) => ({
              ...prev,
              [bId]: msg,
            }));
          }
          refreshLastSearch();
        }}
      />

      <PosQrPaymentModal
        booking={posQrBooking}
        onClose={() => setPosQrBooking(null)}
        onSuccess={(msg) => {
          if (posQrBooking) {
            const bId = posQrBooking.bookingId;
            setRecentActionMessages((prev) => ({
              ...prev,
              [bId]: msg,
            }));
          }
          setPosQrBooking(null);
          refreshLastSearch();
        }}
      />
    </div>
  );
}
