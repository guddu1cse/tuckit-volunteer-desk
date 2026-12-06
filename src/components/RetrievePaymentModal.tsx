import { useCallback, useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  QrCode,
  RefreshCw,
  Smartphone,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { ActiveBooking, InitiateCollectionResponse } from "@/types";
import { pollRetrievePaymentStatus } from "@/services/bookings";

interface RetrievePaymentModalProps {
  booking: ActiveBooking | null;
  paymentData: InitiateCollectionResponse | null;
  onClose: () => void;
  onPaymentCompleted: (message: string) => void;
}

export default function RetrievePaymentModal({
  booking,
  paymentData,
  onClose,
  onPaymentCompleted,
}: RetrievePaymentModalProps) {
  const [isPaid, setIsPaid] = useState(false);
  const [paidMessage, setPaidMessage] = useState<string | null>(null);
  const [checkingNow, setCheckingNow] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const checkPaymentStatus = useCallback(
    async (manual = false) => {
      if (!booking?.bookingId || isPaid) return;
      if (manual) setCheckingNow(true);
      try {
        const res = await pollRetrievePaymentStatus(booking.bookingId);
        if (res.isPaid || res.status === "SUCCESS") {
          const msg =
            res.message ||
            "Payment received! Locker has been unlocked for retrieval.";
          setIsPaid(true);
          setPaidMessage(msg);
          toast.success(msg);
          onPaymentCompleted(msg);
        } else if (manual) {
          toast.info("Payment still pending. Waiting for customer...");
        }
      } catch {
        if (manual) {
          toast.error("Unable to check payment status right now.");
        }
      } finally {
        if (manual) setCheckingNow(false);
      }
    },
    [booking?.bookingId, isPaid, onPaymentCompleted],
  );

  useEffect(() => {
    setIsPaid(false);
    setPaidMessage(null);
    setCopiedLink(false);
  }, [booking?.bookingId, paymentData?.paymentId]);

  useEffect(() => {
    if (!booking?.bookingId || !paymentData || isPaid) return;

    const intervalId = window.setInterval(() => {
      void checkPaymentStatus(false);
    }, 3000);

    return () => window.clearInterval(intervalId);
  }, [booking?.bookingId, paymentData, isPaid, checkPaymentStatus]);

  if (!booking || !paymentData) return null;

  const qrValue =
    paymentData.upiIntentUrl ||
    paymentData.paymentLink ||
    paymentData.qrCode ||
    "";
  const showImageQr =
    !paymentData.upiIntentUrl &&
    !paymentData.paymentLink &&
    Boolean(paymentData.qrCode);

  const handleCopyLink = async () => {
    if (!paymentData.paymentLink) return;
    try {
      await navigator.clipboard.writeText(paymentData.paymentLink);
      setCopiedLink(true);
      toast.success("Payment link copied");
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast.error("Failed to copy link");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/65 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="retrieve-qr-title"
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden safe-bottom max-h-[94dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-11 w-11 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
              <QrCode className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="retrieve-qr-title"
                className="text-base font-bold text-slate-900 leading-tight"
              >
                Collect Payment • Locker {booking.lockerName}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {booking.userName || "Visitor"} • {booking.userPhone}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment modal"
            className="h-9 w-9 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {isPaid ? (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 text-center space-y-3">
              <div className="mx-auto h-14 w-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-extrabold text-emerald-900">
                Payment Received!
              </h3>
              <p className="text-sm text-emerald-800">
                {paidMessage ||
                  "Locker has been unlocked for visitor retrieval."}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="w-full h-12 mt-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-base transition"
              >
                Done
              </button>
            </div>
          ) : (
            <>
              {/* Payable Amount */}
              <div className="rounded-2xl bg-blue-50 border border-blue-200 px-4 py-3 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                    Payable Amount (incl. GST)
                  </p>
                  <p className="text-xs text-blue-600 mt-0.5">
                    Locker unlocks automatically once paid
                  </p>
                </div>
                <span className="text-2xl font-extrabold text-blue-900 tabular-nums">
                  ₹{Number(paymentData.finalAmount || 0).toFixed(2)}
                </span>
              </div>

              {/* Scannable QR Code */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-col items-center text-center space-y-3">
                <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm">
                  {showImageQr ? (
                    <img
                      src={paymentData.qrCode}
                      alt="UPI Payment QR Code"
                      className="w-52 h-52 object-contain"
                    />
                  ) : qrValue ? (
                    <QRCodeSVG value={qrValue} size={208} level="M" />
                  ) : (
                    <div className="w-52 h-52 flex items-center justify-center text-xs text-slate-400">
                      QR unavailable — use payment link below
                    </div>
                  )}
                </div>
                <p className="text-xs font-medium text-slate-600">
                  Customer can scan this QR from your phone using GPay, PhonePe,
                  Paytm, or any UPI app.
                </p>
              </div>

              {/* Payment Link (Also sent via SMS) */}
              {paymentData.paymentLink && (
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <Smartphone className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>
                      Payment link also sent via SMS to {booking.userPhone}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="h-4 w-4 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          <span>Copy Link</span>
                        </>
                      )}
                    </button>
                    <a
                      href={paymentData.paymentLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-10 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span>Open Link</span>
                    </a>
                  </div>
                </div>
              )}

              {/* Live Polling Footer */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                  <span>Listening for payment (3s)...</span>
                </div>
                <button
                  type="button"
                  onClick={() => checkPaymentStatus(true)}
                  disabled={checkingNow}
                  className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${checkingNow ? "animate-spin" : ""}`}
                  />
                  <span>Check Now</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
