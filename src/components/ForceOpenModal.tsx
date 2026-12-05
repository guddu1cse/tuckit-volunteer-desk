import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  KeyRound,
  Loader2,
  LockOpen,
  MapPin,
  Phone,
  User,
  X,
} from "lucide-react";
import type { ActiveBooking } from "@/types";

interface ForceOpenModalProps {
  booking: ActiveBooking | null;
  loading: boolean;
  onClose: () => void;
  onConfirm: (booking: ActiveBooking, remark: string) => Promise<void>;
}

const QUICK_REMARKS = [
  "Volunteer assistance",
  "Customer PIN / QR issue",
  "Emergency locker open",
];

export default function ForceOpenModal({
  booking,
  loading,
  onClose,
  onConfirm,
}: ForceOpenModalProps) {
  const [passcode, setPasscode] = useState("");
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [remark, setRemark] = useState("");
  const passcodeInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (booking) {
      setPasscode("");
      setPasscodeError(null);
      setRemark("");
      const timer = window.setTimeout(() => {
        passcodeInputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [booking]);

  if (!booking) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const expectedPasscode = booking.passcode ? String(booking.passcode).trim() : "";
    if (!expectedPasscode) {
      setPasscodeError(
        "Passcode is unavailable for this booking. Please contact support.",
      );
      return;
    }

    const enteredPasscode = passcode.trim();
    if (!enteredPasscode || enteredPasscode !== expectedPasscode) {
      setPasscodeError("Please enter the correct passcode");
      passcodeInputRef.current?.focus();
      return;
    }

    setPasscodeError(null);
    const finalRemark = remark.trim() || "Volunteer force open";
    await onConfirm(booking, finalRemark);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="force-open-title"
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-11 w-11 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
              <LockOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="force-open-title"
                className="text-base font-bold text-slate-900 leading-tight"
              >
                Force Open Locker {booking.lockerName}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                Verify visitor passcode before opening locker
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close confirmation"
            className="h-9 w-9 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium truncate">
                <User className="h-4 w-4 text-slate-400 shrink-0" />
                <span className="truncate">{booking.userName || "Visitor"}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-slate-700 font-semibold tabular-nums shrink-0">
                <Phone className="h-3.5 w-3.5 text-slate-400" />
                {booking.userPhone}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span className="truncate">
                {booking.siteName} • {booking.terminalCode}
                {booking.lockNo !== null && booking.lockNo !== undefined
                  ? ` • Lock #${booking.lockNo}`
                  : ""}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="visitor-passcode"
              className="block text-sm font-bold text-slate-800"
            >
              Enter the visitor passcode
            </label>
            <div className="relative">
              <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
              <input
                ref={passcodeInputRef}
                id="visitor-passcode"
                type="tel"
                inputMode="numeric"
                autoComplete="off"
                value={passcode}
                onChange={(e) => {
                  setPasscode(e.target.value);
                  if (passcodeError) setPasscodeError(null);
                }}
                disabled={loading}
                placeholder="Enter visitor passcode"
                className={`w-full h-12 pl-10 pr-4 rounded-xl border bg-slate-50/70 text-slate-900 font-mono font-bold tracking-widest placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 transition ${
                  passcodeError
                    ? "border-red-400 focus:border-red-500 focus:ring-red-500/20"
                    : "border-slate-300 focus:border-orange-500 focus:ring-orange-500/20"
                }`}
              />
            </div>
            {passcodeError && (
              <p
                role="alert"
                className="text-xs font-semibold text-red-600 flex items-center gap-1.5 pt-0.5"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{passcodeError}</span>
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label
              htmlFor="force-open-remark"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
            >
              Reason / Remark (Optional)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_REMARKS.map((chip) => {
                const selected = remark === chip;
                return (
                  <button
                    key={chip}
                    type="button"
                    disabled={loading}
                    onClick={() => setRemark(selected ? "" : chip)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                      selected
                        ? "bg-orange-50 border-orange-400 text-orange-700"
                        : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
            <input
              id="force-open-remark"
              type="text"
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              disabled={loading}
              placeholder="Defaults to 'Volunteer force open'"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="h-12 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 font-semibold text-sm disabled:opacity-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="h-12 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white font-semibold text-sm shadow-sm flex items-center justify-center gap-2 disabled:opacity-60 transition"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Opening...
                </>
              ) : (
                <>
                  <LockOpen className="h-4 w-4" />
                  Submit
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
