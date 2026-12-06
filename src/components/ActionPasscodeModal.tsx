import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Banknote,
  KeyRound,
  Loader2,
  LockOpen,
  MapPin,
  PackageCheck,
  Phone,
  User,
  X,
} from "lucide-react";
import type { ActiveBooking } from "@/types";

export type VolunteerActionType =
  | "RETRIEVE"
  | "MARK_PAID_AND_OPEN"
  | "FORCE_OPEN";

interface ActionPasscodeModalProps {
  booking: ActiveBooking | null;
  actionType: VolunteerActionType | null;
  loading: boolean;
  onClose: () => void;
  onConfirm: (
    booking: ActiveBooking,
    actionType: VolunteerActionType,
    remark: string,
  ) => Promise<void>;
}

const ACTION_CONFIG: Record<
  VolunteerActionType,
  {
    titlePrefix: string;
    subtitle: string;
    quickRemarks: string[];
    defaultRemark: string;
    submitLabel: string;
    loadingLabel: string;
    buttonClass: string;
    iconBgClass: string;
  }
> = {
  RETRIEVE: {
    titlePrefix: "Retrieve Booking",
    subtitle: "Verify visitor passcode to initiate locker retrieval",
    quickRemarks: [
      "Volunteer retrieval",
      "Customer pickup assistance",
      "Generate QR / payment link",
    ],
    defaultRemark: "Volunteer retrieval",
    submitLabel: "Verify & Retrieve",
    loadingLabel: "Processing...",
    buttonClass: "bg-blue-600 hover:bg-blue-700 active:bg-blue-800",
    iconBgClass: "bg-blue-100 text-blue-600",
  },
  MARK_PAID_AND_OPEN: {
    titlePrefix: "Mark Paid (Cash) & Open",
    subtitle: "Confirms offline cash payment & triggers retrieve override",
    quickRemarks: [
      "Volunteer taken offline cash payment",
      "Cash collected at desk",
      "Offline UPI paid at desk",
    ],
    defaultRemark: "Volunteer taken offline cash payment",
    submitLabel: "Confirm Cash & Open",
    loadingLabel: "Confirming & Opening...",
    buttonClass: "bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800",
    iconBgClass: "bg-emerald-100 text-emerald-600",
  },
  FORCE_OPEN: {
    titlePrefix: "Force Open Locker",
    subtitle: "Verify visitor passcode before opening locker",
    quickRemarks: [
      "Volunteer assistance",
      "Customer PIN / QR issue",
      "Emergency locker open",
    ],
    defaultRemark: "Volunteer force open",
    submitLabel: "Submit",
    loadingLabel: "Opening...",
    buttonClass: "bg-orange-500 hover:bg-orange-600 active:bg-orange-700",
    iconBgClass: "bg-orange-100 text-orange-600",
  },
};

export default function ActionPasscodeModal({
  booking,
  actionType,
  loading,
  onClose,
  onConfirm,
}: ActionPasscodeModalProps) {
  const [passcode, setPasscode] = useState("");
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [remark, setRemark] = useState("");
  const passcodeInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (booking && actionType) {
      setPasscode("");
      setPasscodeError(null);
      setRemark(
        actionType === "MARK_PAID_AND_OPEN"
          ? ACTION_CONFIG.MARK_PAID_AND_OPEN.defaultRemark
          : "",
      );
      const timer = window.setTimeout(() => {
        passcodeInputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [booking, actionType]);

  if (!booking || !actionType) return null;

  const config = ACTION_CONFIG[actionType];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const expectedPasscode = booking.passcode
      ? String(booking.passcode).trim()
      : "";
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
    const finalRemark = remark.trim() || config.defaultRemark;
    await onConfirm(booking, actionType, finalRemark);
  };

  const renderIcon = () => {
    if (actionType === "RETRIEVE") return <PackageCheck className="h-5 w-5" />;
    if (actionType === "MARK_PAID_AND_OPEN")
      return <Banknote className="h-5 w-5" />;
    return <LockOpen className="h-5 w-5" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="action-modal-title"
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden safe-bottom max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-11 w-11 rounded-2xl flex items-center justify-center shrink-0 ${config.iconBgClass}`}
            >
              {renderIcon()}
            </div>
            <div className="min-w-0">
              <h2
                id="action-modal-title"
                className="text-base font-bold text-slate-900 leading-tight"
              >
                {config.titlePrefix} • {booking.lockerName}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">{config.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close modal"
            className="h-9 w-9 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-5 space-y-4 overflow-y-auto"
        >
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

          {actionType === "MARK_PAID_AND_OPEN" && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-800">
                Cash Payment to Confirm
              </span>
              <span className="text-base font-extrabold text-emerald-900 tabular-nums">
                ₹{(booking.pendingBalance || 0).toFixed(2)}
              </span>
            </div>
          )}

          {actionType === "RETRIEVE" && (booking.pendingBalance || 0) > 0 && (
            <div className="rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2.5 text-xs text-blue-800 font-medium">
              Pending balance:{" "}
              <strong className="font-bold">
                ₹{(booking.pendingBalance || 0).toFixed(2)}
              </strong>{" "}
              — a scannable payment QR & SMS link will be shown after
              verification.
            </div>
          )}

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
              htmlFor="action-remark"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
            >
              Reason / Remark (Optional)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {config.quickRemarks.map((chip) => {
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
              id="action-remark"
              type="text"
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              disabled={loading}
              placeholder={`Defaults to '${config.defaultRemark}'`}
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
              className={`h-12 rounded-xl text-white font-semibold text-sm shadow-sm flex items-center justify-center gap-2 disabled:opacity-60 transition ${config.buttonClass}`}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{config.loadingLabel}</span>
                </>
              ) : (
                <>
                  {renderIcon()}
                  <span>{config.submitLabel}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
