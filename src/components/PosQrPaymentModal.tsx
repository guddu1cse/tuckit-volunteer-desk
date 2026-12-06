import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import jsQR from "jsqr";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  CreditCard,
  KeyRound,
  Keyboard,
  Loader2,
  LockOpen,
  MapPin,
  Phone,
  RefreshCw,
  ScanLine,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/services/api";
import {
  confirmManualPayment,
  manualOverrideRetrieve,
} from "@/services/bookings";
import type { ActiveBooking } from "@/types";
import {
  last10Digits,
  parsePosQrPayload,
  type PosQrPayload,
} from "@/utils/posQr";

interface PosQrPaymentModalProps {
  booking: ActiveBooking | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export default function PosQrPaymentModal({
  booking,
  onClose,
  onSuccess,
}: PosQrPaymentModalProps) {
  const [step, setStep] = useState<"passcode" | "scan">("passcode");
  const [passcode, setPasscode] = useState("");
  const [passcodeError, setPasscodeError] = useState<string | null>(null);

  const [cameraStatus, setCameraStatus] = useState<
    "idle" | "starting" | "active" | "error"
  >("idle");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanWarning, setScanWarning] = useState<string | null>(null);

  const [showManualInput, setShowManualInput] = useState(false);
  const [manualQrText, setManualQrText] = useState("");
  const [parsedQr, setParsedQr] = useState<PosQrPayload | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const passcodeInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastInvalidToastRef = useRef(0);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleQrTextDetected = useCallback(
    (rawText: string, fromManual = false) => {
      const parsed = parsePosQrPayload(rawText);
      if (!parsed) {
        const msg =
          "Invalid POS QR format. Expected BAND_ID:.../TXN_ID:.../AMOUNT:.../MOBILE_NO:...";
        setScanWarning(msg);
        if (fromManual) {
          toast.error(msg);
        } else {
          const now = Date.now();
          if (now - lastInvalidToastRef.current > 2500) {
            lastInvalidToastRef.current = now;
            toast.error("Unrecognized QR code. Please scan the POS QR.");
          }
        }
        return false;
      }

      setScanWarning(null);
      setParsedQr(parsed);
      stopCamera();
      setCameraStatus("idle");
      return true;
    },
    [stopCamera],
  );

  const startScanner = useCallback(async () => {
    stopCamera();
    setScanWarning(null);
    setCameraError(null);
    setCameraStatus("starting");

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraStatus("error");
      setCameraError(
        "Camera access is not available in this browser. Use 'Enter QR Text Manually' below.",
      );
      setShowManualInput(true);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stopCamera();
        return;
      }

      video.srcObject = stream;
      await video.play();
      setCameraStatus("active");

      const scanFrame = () => {
        const vid = videoRef.current;
        const canvas = canvasRef.current;
        if (!vid || !canvas || !streamRef.current) return;

        if (vid.readyState >= vid.HAVE_ENOUGH_DATA && vid.videoWidth > 0) {
          canvas.width = vid.videoWidth;
          canvas.height = vid.videoHeight;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
            const imageData = ctx.getImageData(
              0,
              0,
              canvas.width,
              canvas.height,
            );
            const decoded = jsQR(
              imageData.data,
              imageData.width,
              imageData.height,
              { inversionAttempts: "attemptBoth" },
            );
            if (decoded?.data) {
              const accepted = handleQrTextDetected(decoded.data, false);
              if (accepted) return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      stopCamera();
      setCameraStatus("error");
      setCameraError(
        "Camera permission denied or unavailable. Please allow camera access or enter the QR text manually.",
      );
      setShowManualInput(true);
    }
  }, [handleQrTextDetected, stopCamera]);

  useEffect(() => {
    if (booking) {
      setStep("passcode");
      setPasscode("");
      setPasscodeError(null);
      setParsedQr(null);
      setScanWarning(null);
      setCameraError(null);
      setCameraStatus("idle");
      setShowManualInput(false);
      setManualQrText("");
      const timer = window.setTimeout(() => {
        passcodeInputRef.current?.focus();
      }, 60);
      return () => {
        window.clearTimeout(timer);
        stopCamera();
      };
    } else {
      stopCamera();
    }
  }, [booking, stopCamera]);

  useEffect(() => {
    if (booking && step === "scan" && !parsedQr) {
      void startScanner();
    }
    return () => {
      if (step !== "scan" || parsedQr) {
        stopCamera();
      }
    };
  }, [booking, step, parsedQr, startScanner, stopCamera]);

  if (!booking) return null;

  const applicableAmount = Number(booking.pendingBalance || 0);
  const isQrAmountSufficient =
    parsedQr !== null && parsedQr.amount >= applicableAmount;
  const bookingLast10 = last10Digits(booking.userPhone);
  const qrLast10 = last10Digits(parsedQr?.mobileNo);
  const mobileMismatch =
    Boolean(parsedQr?.mobileNo) &&
    Boolean(bookingLast10) &&
    qrLast10 !== bookingLast10;

  const handlePasscodeSubmit = (e: FormEvent) => {
    e.preventDefault();
    const expectedPasscode = booking.passcode
      ? String(booking.passcode).trim()
      : "";
    if (!expectedPasscode) {
      setPasscodeError(
        "Passcode is unavailable for this booking. Please contact support.",
      );
      return;
    }

    const entered = passcode.trim();
    if (!entered || entered !== expectedPasscode) {
      setPasscodeError("Please enter the correct passcode");
      passcodeInputRef.current?.focus();
      return;
    }

    setPasscodeError(null);
    setStep("scan");
  };

  const handleManualParse = (e: FormEvent) => {
    e.preventDefault();
    if (!manualQrText.trim()) return;
    handleQrTextDetected(manualQrText, true);
  };

  const handleRescan = () => {
    setParsedQr(null);
    setScanWarning(null);
    setManualQrText("");
  };

  const handleConfirmPosAndOpen = async () => {
    if (!parsedQr || !isQrAmountSufficient || submitting) return;

    setSubmitting(true);
    const remark = `POS QR Payment | TXN_ID: ${parsedQr.txnId} | BAND_ID: ${parsedQr.bandId || "N/A"} | AMOUNT: ₹${parsedQr.amount.toFixed(2)} | MOBILE: ${parsedQr.mobileNo || "N/A"}`;

    try {
      if (applicableAmount > 0) {
        const payRes = await confirmManualPayment({
          bookingId: booking.bookingId,
          remark,
        });
        if (payRes.success === false) {
          throw new Error(payRes.message || "Failed to confirm POS payment");
        }
      }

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
          `POS QR verified (TXN ${parsedQr.txnId}) & Locker ${booking.lockerName} opened!`;
        toast.success(msg);
        onSuccess(msg);
      } catch (overrideErr) {
        const overrideMsg =
          overrideErr instanceof ApiError
            ? overrideErr.message
            : "Manual override failed";
        toast.error(
          `POS payment confirmed, but retrieve override failed: ${overrideMsg}`,
        );
        onSuccess(
          `POS payment recorded (TXN ${parsedQr.txnId}). Use Force Open if locker did not open.`,
        );
      }
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Failed to process POS QR payment";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/65 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pos-qr-title"
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden safe-bottom max-h-[94dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3.5 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-11 w-11 rounded-2xl bg-violet-100 text-violet-600 flex items-center justify-center shrink-0">
              <CreditCard className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="pos-qr-title"
                className="text-base font-bold text-slate-900 leading-tight"
              >
                POS QR Payment • {booking.lockerName}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {step === "passcode"
                  ? "Step 1 of 2: Confirm visitor passcode"
                  : "Step 2 of 2: Scan POS QR & verify amount"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (submitting) return;
              stopCamera();
              onClose();
            }}
            disabled={submitting}
            aria-label="Close POS QR modal"
            className="h-9 w-9 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Booking & Applicable Amount Summary */}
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
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-500 truncate">
                <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="truncate">
                  {booking.siteName} • {booking.terminalCode}
                </span>
              </span>
              <span className="font-bold text-violet-700 tabular-nums shrink-0">
                Payable: ₹{applicableAmount.toFixed(2)}
              </span>
            </div>
          </div>

          {step === "passcode" ? (
            <form onSubmit={handlePasscodeSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="pos-visitor-passcode"
                  className="block text-sm font-bold text-slate-800"
                >
                  Enter the visitor passcode
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                  <input
                    ref={passcodeInputRef}
                    id="pos-visitor-passcode"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="off"
                    value={passcode}
                    onChange={(e) => {
                      setPasscode(e.target.value);
                      if (passcodeError) setPasscodeError(null);
                    }}
                    placeholder="Enter visitor passcode"
                    className={`w-full h-12 pl-10 pr-4 rounded-xl border bg-slate-50/70 text-slate-900 font-mono font-bold tracking-widest placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 transition ${
                      passcodeError
                        ? "border-red-400 focus:border-red-500 focus:ring-red-500/20"
                        : "border-slate-300 focus:border-violet-500 focus:ring-violet-500/20"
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

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-12 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-12 rounded-xl bg-violet-600 hover:bg-violet-700 active:bg-violet-800 text-white font-semibold text-sm shadow-sm flex items-center justify-center gap-2 transition"
                >
                  <ScanLine className="h-4 w-4" />
                  <span>Verify & Scan QR</span>
                </button>
              </div>
            </form>
          ) : !parsedQr ? (
            <div className="space-y-3.5">
              {/* Camera Scanner */}
              <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={`w-full h-full object-cover ${
                    cameraStatus === "active" ? "opacity-100" : "opacity-0"
                  }`}
                />
                <canvas ref={canvasRef} className="hidden" />

                {cameraStatus === "active" && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="w-48 h-48 sm:w-52 sm:h-52 rounded-2xl border-2 border-violet-400/90 shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]" />
                  </div>
                )}

                {cameraStatus === "starting" && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white">
                    <Loader2 className="h-7 w-7 animate-spin text-violet-400" />
                    <span className="text-xs font-medium">
                      Starting rear camera...
                    </span>
                  </div>
                )}

                {cameraStatus === "error" && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-5 text-center text-white">
                    <Camera className="h-8 w-8 text-slate-400" />
                    <p className="text-xs text-slate-200 leading-relaxed">
                      {cameraError}
                    </p>
                    <button
                      type="button"
                      onClick={() => void startScanner()}
                      className="h-9 px-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry Camera
                    </button>
                  </div>
                )}
              </div>

              {scanWarning && (
                <p className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{scanWarning}</span>
                </p>
              )}

              <p className="text-xs text-center text-slate-500">
                Point camera at the POS QR receipt. QR amount must be at least{" "}
                <strong className="text-slate-700">
                  ₹{applicableAmount.toFixed(2)}
                </strong>
                .
              </p>

              {/* Manual / Paste Fallback */}
              <div className="border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setShowManualInput((prev) => !prev)}
                  className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Keyboard className="h-4 w-4" />
                  <span>
                    {showManualInput
                      ? "Hide Manual QR Input"
                      : "Enter / Paste QR Text Manually"}
                  </span>
                </button>

                {showManualInput && (
                  <form onSubmit={handleManualParse} className="mt-2.5 space-y-2">
                    <input
                      type="text"
                      value={manualQrText}
                      onChange={(e) => setManualQrText(e.target.value)}
                      placeholder="BAND_ID:.../TXN_ID:.../AMOUNT:.../MOBILE_NO:..."
                      className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                    />
                    <button
                      type="submit"
                      disabled={!manualQrText.trim()}
                      className="w-full h-10 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-xs font-bold transition"
                    >
                      Verify QR Payload
                    </button>
                  </form>
                )}
              </div>
            </div>
          ) : (
            /* Scanned QR Verification Summary */
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium">TXN ID</span>
                  <span className="font-mono font-bold text-slate-900 break-all text-right">
                    {parsedQr.txnId}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium">BAND ID</span>
                  <span className="font-mono font-bold text-slate-800">
                    {parsedQr.bandId || "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium">
                    QR Mobile No
                  </span>
                  <span className="font-semibold text-slate-800 tabular-nums">
                    {parsedQr.mobileNo || "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                  <span className="text-slate-600 font-semibold">
                    POS QR Amount
                  </span>
                  <span className="text-base font-extrabold text-slate-900 tabular-nums">
                    ₹{parsedQr.amount.toFixed(2)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600 font-semibold">
                    Applicable Payable
                  </span>
                  <span className="text-sm font-bold text-slate-700 tabular-nums">
                    ₹{applicableAmount.toFixed(2)}
                  </span>
                </div>
              </div>

              {mobileMismatch && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    QR mobile ({parsedQr.mobileNo}) differs from booking phone (
                    {booking.userPhone}). Verify visitor before confirming.
                  </span>
                </div>
              )}

              {isQrAmountSufficient ? (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>
                    QR Amount Verified (₹{parsedQr.amount.toFixed(2)} ≥ ₹
                    {applicableAmount.toFixed(2)})
                  </span>
                </div>
              ) : (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-3 text-xs font-semibold text-red-700 flex items-start gap-2"
                >
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                  <span>
                    QR amount (₹{parsedQr.amount.toFixed(2)}) must be at least
                    the customer applicable amount (₹
                    {applicableAmount.toFixed(2)}).
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleRescan}
                  disabled={submitting}
                  className="h-12 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Scan Again</span>
                </button>

                {isQrAmountSufficient ? (
                  <button
                    type="button"
                    onClick={handleConfirmPosAndOpen}
                    disabled={submitting}
                    className="h-12 rounded-xl bg-violet-600 hover:bg-violet-700 active:bg-violet-800 text-white font-semibold text-sm shadow-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Opening...</span>
                      </>
                    ) : (
                      <>
                        <LockOpen className="h-4 w-4" />
                        <span>Confirm & Open</span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-12 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm transition"
                  >
                    Close
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
