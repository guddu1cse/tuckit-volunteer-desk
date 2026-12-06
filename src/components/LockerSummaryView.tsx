import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Layers,
  Lock,
  RefreshCw,
  Search,
  Server,
} from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/services/api";
import { fetchSiteLockerSummary } from "@/services/lockerSummary";
import type { SiteLockerSummaryData } from "@/types";

interface LockerSummaryViewProps {
  onBackToDesk: () => void;
  onSelectOccupiedLocker: (lockerName: string) => void;
}

function formatStatusLabel(status: string): string {
  switch (status) {
    case "OCCUPIED":
      return "Occupied";
    case "STORE_PENDING_OPEN":
      return "Store Open";
    case "STORE_PENDING_CLOSE":
      return "Store Close";
    case "COLLECT_PENDING_OPEN":
      return "Collect Open";
    case "COLLECT_PENDING_CLOSE":
      return "Collect Close";
    default:
      return status;
  }
}

export default function LockerSummaryView({
  onBackToDesk,
  onSelectOccupiedLocker,
}: LockerSummaryViewProps) {
  const [data, setData] = useState<SiteLockerSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCounter, setSelectedCounter] = useState<string>("ALL");
  const [selectedTerminal, setSelectedTerminal] = useState<string>("ALL");
  const [lockerFilter, setLockerFilter] = useState("");

  const loadSummary = useCallback(async (isRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSiteLockerSummary();
      setData(res);
      if (isRefresh) {
        toast.success("Locker summary refreshed");
      }
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Failed to load locker summary.";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary(false);
  }, [loadSummary]);

  const terminalOptions = useMemo(() => {
    if (!data) return [];
    const terminals =
      selectedCounter === "ALL"
        ? data.counters.flatMap((c) => c.terminals)
        : data.counters.find((c) => c.counterKey === selectedCounter)
            ?.terminals || [];
    return terminals;
  }, [data, selectedCounter]);

  const filteredOccupiedLockers = useMemo(() => {
    if (!data) return [];
    const query = lockerFilter.trim().toLowerCase();
    return data.occupiedLockers.filter((item) => {
      if (selectedCounter !== "ALL" && item.counterKey !== selectedCounter) {
        return false;
      }
      if (selectedTerminal !== "ALL" && item.terminalCode !== selectedTerminal) {
        return false;
      }
      if (query) {
        const matchName = item.lockerName.toLowerCase().includes(query);
        const matchTerm = item.terminalCode.toLowerCase().includes(query);
        if (!matchName && !matchTerm) return false;
      }
      return true;
    });
  }, [data, selectedCounter, selectedTerminal, lockerFilter]);

  return (
    <div className="space-y-5">
      {/* Top Action Row */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToDesk}
          className="h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 text-sm font-semibold inline-flex items-center gap-1.5 transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Search</span>
        </button>

        <button
          type="button"
          onClick={() => void loadSummary(true)}
          disabled={loading}
          className="h-10 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 active:bg-slate-950 text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 transition"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {loading && !data ? (
        <div className="space-y-3" aria-busy="true">
          <div className="grid grid-cols-3 gap-2.5">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-20 rounded-2xl bg-white border border-slate-200 animate-pulse"
              />
            ))}
          </div>
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-40 rounded-2xl bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      ) : error && !data ? (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-red-800">{error}</p>
          <button
            type="button"
            onClick={() => void loadSummary(false)}
            className="h-10 px-4 rounded-xl bg-white border border-red-200 text-red-700 font-semibold text-sm inline-flex items-center gap-1.5"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Retry</span>
          </button>
        </div>
      ) : data ? (
        <>
          {/* Overall Site Summary */}
          <section className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-orange-50 border border-orange-200 p-3.5 text-center">
              <p className="text-[11px] font-bold uppercase tracking-wider text-orange-700">
                Occupied
              </p>
              <p className="text-2xl font-extrabold text-orange-900 tabular-nums mt-0.5">
                {data.occupied}
              </p>
            </div>
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 text-center">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                Available
              </p>
              <p className="text-2xl font-extrabold text-emerald-900 tabular-nums mt-0.5">
                {data.available}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-3.5 text-center shadow-soft">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total
              </p>
              <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                {data.total}
              </p>
            </div>
          </section>

          {/* Counter A, B, C Sections */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 px-1">
              <Layers className="h-4 w-4 text-slate-500" />
              <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                Counter &amp; Terminal Summary
              </h2>
            </div>

            {data.counters.map((counter) => (
              <div
                key={counter.counterKey}
                className="bg-white rounded-2xl border border-slate-200 shadow-soft overflow-hidden"
              >
                {/* Counter Header */}
                <div className="px-4 py-3.5 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="h-8 w-8 rounded-xl bg-slate-900 text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                      {counter.counterKey}
                    </span>
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900 leading-tight">
                        {counter.label}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {counter.terminals.length}{" "}
                        {counter.terminals.length === 1
                          ? "Terminal"
                          : "Terminals"}{" "}
                        • {counter.total} Lockers
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
                    <span className="px-2.5 py-1 rounded-full bg-orange-100 text-orange-800">
                      {counter.occupied} Occupied
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                      {counter.available} Available
                    </span>
                  </div>
                </div>

                <div className="p-4 space-y-3.5">
                  {/* Counter Category Summary */}
                  {counter.categories.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        {counter.label} Category Breakdown
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {counter.categories.map((cat) => (
                          <div
                            key={cat.key}
                            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs flex items-center gap-2"
                          >
                            <span className="font-bold text-slate-800">
                              {cat.size}
                              {cat.categoryName &&
                              cat.categoryName.toUpperCase() !==
                                cat.size.toUpperCase()
                                ? ` (${cat.categoryName})`
                                : ""}
                            </span>
                            <span className="text-orange-700 font-bold tabular-nums">
                              {cat.occupied} Occ
                            </span>
                            <span className="text-slate-300">/</span>
                            <span className="text-emerald-700 font-bold tabular-nums">
                              {cat.available} Avail
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Terminal-wise & Category-wise Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {counter.terminals.map((term) => (
                      <div
                        key={term.terminalId}
                        className="rounded-xl border border-slate-200/90 bg-white p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1.5">
                            <Server className="h-4 w-4 text-slate-400" />
                            <span className="font-extrabold text-sm text-slate-900">
                              Terminal {term.terminalCode}
                            </span>
                          </div>
                          <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                            <span className="text-orange-700">
                              {term.occupied} Occ
                            </span>{" "}
                            •{" "}
                            <span className="text-emerald-700">
                              {term.available} Avail
                            </span>
                          </span>
                        </div>

                        {term.categories.length > 0 && (
                          <div className="border-t border-slate-100 pt-2 space-y-1">
                            <div className="grid grid-cols-4 text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
                              <span>Size</span>
                              <span className="text-right">Occ</span>
                              <span className="text-right">Avail</span>
                              <span className="text-right">Total</span>
                            </div>
                            {term.categories.map((cat) => (
                              <div
                                key={cat.key}
                                className="grid grid-cols-4 text-xs items-center px-1 py-0.5 rounded bg-slate-50/70 tabular-nums"
                              >
                                <span
                                  className="font-bold text-slate-800 truncate"
                                  title={cat.categoryName}
                                >
                                  {cat.size}
                                </span>
                                <span className="text-right font-bold text-orange-700">
                                  {cat.occupied}
                                </span>
                                <span className="text-right font-bold text-emerald-700">
                                  {cat.available}
                                </span>
                                <span className="text-right font-semibold text-slate-600">
                                  {cat.total}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </section>

          {/* All Occupied Lockers List */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-soft p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-orange-600" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  Occupied Lockers ({filteredOccupiedLockers.length})
                </h2>
              </div>
              <span className="text-[11px] text-slate-500">
                Tap any locker to open booking
              </span>
            </div>

            {/* Counter Filter Pills */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedCounter("ALL");
                  setSelectedTerminal("ALL");
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                  selectedCounter === "ALL"
                    ? "bg-slate-900 border-slate-900 text-white"
                    : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                All ({data.occupied})
              </button>
              {data.counters.map((c) => (
                <button
                  key={c.counterKey}
                  type="button"
                  onClick={() => {
                    setSelectedCounter(c.counterKey);
                    setSelectedTerminal("ALL");
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                    selectedCounter === c.counterKey
                      ? "bg-slate-900 border-slate-900 text-white"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {c.label} ({c.occupied})
                </button>
              ))}
            </div>

            {/* Terminal Pills when Counter selected (or always compact) */}
            {terminalOptions.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedTerminal("ALL")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                    selectedTerminal === "ALL"
                      ? "bg-orange-500 border-orange-500 text-white"
                      : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  All Terminals
                </button>
                {terminalOptions.map((t) => (
                  <button
                    key={t.terminalId}
                    type="button"
                    onClick={() => setSelectedTerminal(t.terminalCode)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                      selectedTerminal === t.terminalCode
                        ? "bg-orange-500 border-orange-500 text-white"
                        : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {t.terminalCode} ({t.occupied})
                  </button>
                ))}
              </div>
            )}

            {/* Filter Occupied List */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={lockerFilter}
                onChange={(e) => setLockerFilter(e.target.value)}
                placeholder="Filter occupied locker or terminal..."
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
              />
            </div>

            {filteredOccupiedLockers.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-slate-100 py-6 text-center text-xs font-medium text-slate-500">
                No occupied lockers match the selected filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {filteredOccupiedLockers.map((locker) => (
                  <button
                    key={locker.lockerId}
                    type="button"
                    onClick={() => onSelectOccupiedLocker(locker.lockerName)}
                    className="w-full text-left rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-orange-50/60 hover:border-orange-300 active:bg-orange-100/70 px-3 py-2.5 flex items-center justify-between gap-2 transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-extrabold text-sm text-slate-900">
                          {/^locker\b/i.test(locker.lockerName)
                            ? locker.lockerName
                            : `Locker ${locker.lockerName}`}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700 text-[10px] font-bold">
                          {locker.terminalCode}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 text-[10px] font-bold">
                          {locker.size}
                        </span>
                      </div>
                      <p className="text-[11px] font-semibold text-orange-700 mt-0.5">
                        {formatStatusLabel(locker.status)}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
