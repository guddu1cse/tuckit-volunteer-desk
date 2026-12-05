import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockOpen,
  LogOut,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import tLogo from "@/assets/tuckit-t-logo.svg";
import ForceOpenModal from "@/components/ForceOpenModal";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/services/api";
import {
  forceOpenLocker,
  searchActiveBookingsByMobile,
} from "@/services/bookings";
import type { ActiveBooking } from "@/types";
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

  const [mobileInput, setMobileInput] = useState("");
  const [searchedMobile, setSearchedMobile] = useState("");
  const [bookings, setBookings] = useState<ActiveBooking[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [loggingOut, setLoggingOut] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<ActiveBooking | null>(
    null,
  );
  const [openingLocker, setOpeningLocker] = useState(false);
  const [recentlyOpenedIds, setRecentlyOpenedIds] = useState<
    Record<string, string>
  >({});
  const [visiblePasscodeIds, setVisiblePasscodeIds] = useState<
    Record<string, boolean>
  >({});

  const requestCounterRef = useRef(0);
  const debounceTimerRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const togglePasscodeVisibility = (bookingId: string) => {
    setVisiblePasscodeIds((prev) => ({
      ...prev,
      [bookingId]: !prev[bookingId],
    }));
  };

  const canSearchBookings = hasPermission("PAGE:BOOKINGS");
  const canForceOpen = hasPermission("ACTION:LOCKER_FORCE_OPEN");

  const runSearch = async (digits: string) => {
    const clean = digits.replace(/\D/g, "").slice(0, 10);
    if (!clean) {
      setBookings([]);
      setHasSearched(false);
      setSearchedMobile("");
      setSearchError(null);
      return;
    }

    const requestId = ++requestCounterRef.current;
    setLoading(true);
    setSearchError(null);
    setSearchedMobile(clean);

    try {
      const data = await searchActiveBookingsByMobile(clean);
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

  // Auto-search with a 1s debounce once 5+ digits are entered
  useEffect(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    if (mobileInput.length === 0) {
      requestCounterRef.current++;
      setBookings([]);
      setHasSearched(false);
      setSearchedMobile("");
      setSearchError(null);
      setLoading(false);
      return;
    }

    if (mobileInput.length >= 5) {
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        runSearch(mobileInput);
      }, 1000);
    }

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [mobileInput]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (!mobileInput.trim()) {
      toast.error("Please enter a mobile number");
      inputRef.current?.focus();
      return;
    }
    runSearch(mobileInput);
  };

  const handleClear = () => {
    setMobileInput("");
    setBookings([]);
    setHasSearched(false);
    setSearchedMobile("");
    setSearchError(null);
    inputRef.current?.focus();
  };

  const handleConfirmForceOpen = async (
    booking: ActiveBooking,
    remark: string,
  ) => {
    setOpeningLocker(true);
    try {
      const res = await forceOpenLocker({
        terminalId: booking.terminalId,
        lockerId: booking.lockerId,
        remark,
      });

      const msg =
        res?.message || `Force open sent for locker ${booking.lockerName}`;
      toast.success(msg);

      setRecentlyOpenedIds((prev) => ({
        ...prev,
        [booking.bookingId]: msg,
      }));
      setSelectedBooking(null);

      if (searchedMobile) {
        runSearch(searchedMobile);
      }
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Failed to force open locker. Please try again.";
      toast.error(msg);
    } finally {
      setOpeningLocker(false);
    }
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

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-600 active:bg-red-100 text-slate-700 font-semibold text-sm inline-flex items-center gap-1.5 shrink-0 transition disabled:opacity-50"
          >
            {loggingOut ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogOut className="h-4 w-4" />
            )}
            <span>Logout</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-2xl mx-auto px-4 py-5 pb-10 space-y-5 safe-bottom">
        {(!canSearchBookings || !canForceOpen) && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-amber-900">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold">Limited Account Permissions</p>
              <p className="text-amber-800 mt-0.5">
                Your admin account may not have{" "}
                {!canSearchBookings ? "booking lookup" : ""}
                {!canSearchBookings && !canForceOpen ? " or " : ""}
                {!canForceOpen ? "force-open locker" : ""} permission enabled.
              </p>
            </div>
          </div>
        )}

        {/* Mobile Number Lookup Card */}
        <section className="bg-white rounded-2xl shadow-soft border border-slate-200/90 p-4 sm:p-5">
          <form onSubmit={handleSearchSubmit} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="visitor-mobile"
                className="text-sm font-bold text-slate-800"
              >
                Visitor Mobile Number
              </label>
              <span className="text-xs text-slate-400 tabular-nums">
                {mobileInput.length}/10 digits
              </span>
            </div>

            <div className="relative">
              <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400 pointer-events-none" />
              <input
                ref={inputRef}
                id="visitor-mobile"
                type="tel"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={10}
                autoFocus
                value={mobileInput}
                onChange={(e) =>
                  setMobileInput(e.target.value.replace(/\D/g, "").slice(0, 10))
                }
                placeholder="Enter 10-digit mobile number"
                className="w-full h-12 py-3 pl-11 pr-11 rounded-xl border border-slate-300 bg-slate-50/60 text-slate-900 font-semibold tracking-wide tabular-nums placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:bg-white focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 transition"
              />
              {mobileInput && (
                <button
                  type="button"
                  onClick={handleClear}
                  aria-label="Clear mobile number"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || !mobileInput.trim()}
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
              Search by visitor mobile number
            </h2>
            <p className="text-sm text-slate-500 mt-1 max-w-xs mx-auto">
              Active bookings for that number will appear here with a{" "}
              <span className="font-semibold text-slate-700">
                Force Open Locker
              </span>{" "}
              button.
            </p>
          </div>
        )}

        {!loading && hasSearched && searchError && (
          <div className="rounded-2xl bg-red-50 border border-red-200 p-5 text-center space-y-3">
            <p className="text-sm font-semibold text-red-800">{searchError}</p>
            <button
              type="button"
              onClick={() => runSearch(searchedMobile)}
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
                {searchedMobile}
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
                  {searchedMobile}
                </span>
              </p>
              <button
                type="button"
                onClick={() => runSearch(searchedMobile)}
                className="h-9 px-3 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200/70 active:bg-slate-200 inline-flex items-center gap-1.5 transition"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>

            <div className="space-y-3">
              {bookings.map((booking) => {
                const badge = getStatusBadge(booking);
                const openedMsg = recentlyOpenedIds[booking.bookingId];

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
                            Locker {booking.lockerName}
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

                      <div className="flex items-center justify-between gap-2 min-w-0 sm:col-span-2 pt-1.5 mt-0.5 border-t border-slate-200/70">
                        <div className="flex items-center gap-2 min-w-0">
                          <KeyRound className="h-4 w-4 text-slate-400 shrink-0" />
                          <span className="text-xs font-medium text-slate-500">
                            Passcode:
                          </span>
                          <span className="font-mono text-sm font-bold tracking-widest text-slate-800">
                            {booking.passcode
                              ? visiblePasscodeIds[booking.bookingId]
                                ? booking.passcode
                                : "•".repeat(Math.max(4, booking.passcode.length))
                              : "—"}
                          </span>
                        </div>

                        {booking.passcode && (
                          <button
                            type="button"
                            onClick={() =>
                              togglePasscodeVisibility(booking.bookingId)
                            }
                            aria-label={
                              visiblePasscodeIds[booking.bookingId]
                                ? "Hide passcode"
                                : "Show passcode"
                            }
                            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 active:bg-slate-200 text-slate-600 inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 transition"
                          >
                            {visiblePasscodeIds[booking.bookingId] ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5" />
                                <span>Hide</span>
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                <span>Show</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {booking.pendingBalance > 0 && (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-800">
                        Pending Balance: ₹{booking.pendingBalance}
                      </div>
                    )}

                    {openedMsg && (
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-800 flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>{openedMsg}</span>
                      </div>
                    )}

                    {/* Force Open Locker CTA */}
                    <button
                      type="button"
                      onClick={() => setSelectedBooking(booking)}
                      className="w-full h-12 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white font-bold text-base shadow-sm flex items-center justify-center gap-2 transition"
                    >
                      <LockOpen className="h-5 w-5" />
                      Force Open Locker
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <ForceOpenModal
        booking={selectedBooking}
        loading={openingLocker}
        onClose={() => !openingLocker && setSelectedBooking(null)}
        onConfirm={handleConfirmForceOpen}
      />
    </div>
  );
}
