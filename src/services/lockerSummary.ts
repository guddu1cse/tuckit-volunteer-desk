import type {
  AdminTerminalLockersResponse,
  CategoryBreakdownItem,
  CounterBreakdownItem,
  OccupiedLockerItem,
  SiteLockerSummaryData,
  SiteTerminalsResponse,
  TerminalBreakdownItem,
} from "@/types";
import { apiRequest } from "./api";

const INTERNAL_SITE_CODE = "EE2026";

const OCCUPIED_STATUSES = new Set([
  "OCCUPIED",
  "STORE_PENDING_OPEN",
  "STORE_PENDING_CLOSE",
  "COLLECT_PENDING_OPEN",
  "COLLECT_PENDING_CLOSE",
]);

const SIZE_ORDER: Record<string, number> = {
  XS: 0,
  S: 1,
  M: 2,
  L: 3,
  XL: 4,
};

function isHardwareMetaLocker(
  size?: string | null,
  categoryName?: string | null,
  lockerName?: string | null,
  lockerNumber?: number | null
): boolean {
  const s = (size || "").trim().toUpperCase();
  const c = (categoryName || "").trim().toLowerCase();
  const n = (lockerName || "").trim().toLowerCase();
  return (
    s === "SC" ||
    s === "MB" ||
    s === "SCREEN" ||
    s === "MAINBOARD" ||
    s === "OTHER" ||
    c === "screen" ||
    c === "mainboard" ||
    c === "other" ||
    n === "screen" ||
    n === "mainboard" ||
    (typeof lockerNumber === "number" && lockerNumber < 0)
  );
}

function sortCategories(list: CategoryBreakdownItem[]): CategoryBreakdownItem[] {
  return [...list].sort((a, b) => {
    const orderA = SIZE_ORDER[a.size.toUpperCase()] ?? 99;
    const orderB = SIZE_ORDER[b.size.toUpperCase()] ?? 99;
    if (orderA !== orderB) return orderA - orderB;
    return a.categoryName.localeCompare(b.categoryName);
  });
}

function mergeCategoryMap(
  target: Map<string, CategoryBreakdownItem>,
  item: CategoryBreakdownItem,
) {
  const existing = target.get(item.key);
  if (!existing) {
    target.set(item.key, { ...item });
  } else {
    existing.total += item.total;
    existing.occupied += item.occupied;
    existing.available += item.available;
    existing.other += item.other;
    if (!existing.colorCode && item.colorCode) {
      existing.colorCode = item.colorCode;
    }
  }
}

export async function fetchSiteLockerSummary(): Promise<SiteLockerSummaryData> {
  const siteData = await apiRequest<SiteTerminalsResponse>({
    method: "GET",
    path: `/api/v1/public/event/site/${INTERNAL_SITE_CODE}/terminals`,
    omitAdminToken: true,
    skipUnauthorizedHandler: true,
  });

  const terminals = [...(siteData.terminals || [])].sort((a, b) =>
    (a.terminalCode || "").localeCompare(b.terminalCode || "", undefined, {
      numeric: true,
      sensitivity: "base",
    }),
  );

  const lockerResults = await Promise.allSettled(
    terminals.map((t) =>
      apiRequest<AdminTerminalLockersResponse>({
        method: "GET",
        path: `/api/v1/admin/terminals/${t.terminalId}/lockers`,
      }),
    ),
  );

  const counterMap = new Map<
    string,
    {
      counterKey: string;
      total: number;
      occupied: number;
      available: number;
      other: number;
      categoryMap: Map<string, CategoryBreakdownItem>;
      terminals: TerminalBreakdownItem[];
    }
  >();

  const occupiedLockers: OccupiedLockerItem[] = [];
  let grandTotal = 0;
  let grandOccupied = 0;
  let grandAvailable = 0;
  let grandOther = 0;

  terminals.forEach((terminal, idx) => {
    const code = (terminal.terminalCode || "").trim();
    const counterKey = code ? code.charAt(0).toUpperCase() : "T";

    if (!counterMap.has(counterKey)) {
      counterMap.set(counterKey, {
        counterKey,
        total: 0,
        occupied: 0,
        available: 0,
        other: 0,
        categoryMap: new Map(),
        terminals: [],
      });
    }
    const counterEntry = counterMap.get(counterKey)!;

    // Build category metadata lookup from site terminals payload
    const metaByCategoryId = new Map<
      string,
      { size: string; categoryName: string; colorCode?: string }
    >();
    const metaBySize = new Map<
      string,
      { size: string; categoryName: string; colorCode?: string }
    >();
    for (const s of terminal.sizes || []) {
      if (isHardwareMetaLocker(s.size, s.categoryName)) continue;
      const meta = {
        size: (s.size || "").trim() || "OTHER",
        categoryName: (s.categoryName || s.size || "Other").trim(),
        colorCode: s.colorCode,
      };
      if (s.categoryId) metaByCategoryId.set(s.categoryId, meta);
      if (s.size) metaBySize.set(s.size.trim().toUpperCase(), meta);
    }

    const result = lockerResults[idx];
    const termCategoryMap = new Map<string, CategoryBreakdownItem>();
    let termTotal = 0;
    let termOccupied = 0;
    let termAvailable = 0;
    let termOther = 0;

    if (result.status === "fulfilled" && Array.isArray(result.value?.lockers)) {
      for (const locker of result.value.lockers) {
        const meta =
          (locker.categoryId && metaByCategoryId.get(locker.categoryId)) ||
          (locker.size && metaBySize.get(locker.size.trim().toUpperCase())) ||
          null;

        const sizeCode = (meta?.size || locker.size || "").trim();
        const categoryName = (meta?.categoryName || locker.size || "").trim();

        if (
          !sizeCode ||
          isHardwareMetaLocker(
            sizeCode,
            categoryName,
            locker.lockerName,
            locker.lockerNumber
          )
        ) {
          continue;
        }

        const status = (locker.status || "").toUpperCase();
        const isOccupied = OCCUPIED_STATUSES.has(status);
        const isAvailable = status === "AVAILABLE";

        termTotal += 1;
        if (isOccupied) termOccupied += 1;
        else if (isAvailable) termAvailable += 1;
        else termOther += 1;

        const catKey = `${sizeCode.toUpperCase()}::${categoryName.toLowerCase()}`;
        mergeCategoryMap(termCategoryMap, {
          key: catKey,
          size: sizeCode,
          categoryName,
          colorCode: meta?.colorCode,
          total: 1,
          occupied: isOccupied ? 1 : 0,
          available: isAvailable ? 1 : 0,
          other: !isOccupied && !isAvailable ? 1 : 0,
        });

        if (isOccupied) {
          occupiedLockers.push({
            lockerId: locker.lockerId,
            lockerName:
              locker.lockerName ||
              (locker.lockerNumber !== null && locker.lockerNumber !== undefined
                ? String(locker.lockerNumber)
                : "Locker"),
            lockerNumber: locker.lockerNumber,
            terminalId: terminal.terminalId,
            terminalCode: code,
            counterKey,
            size: sizeCode,
            categoryName,
            status,
          });
        }
      }
    } else {
      // Fallback to public terminal size counts if admin terminal detail fails
      for (const s of terminal.sizes || []) {
        if (isHardwareMetaLocker(s.size, s.categoryName)) continue;
        const total = Number(s.totalCount || 0);
        const available = Number(s.availableCount || 0);
        const occupied = Math.max(0, total - available);
        if (total === 0) continue;

        const sizeCode = (s.size || "OTHER").trim();
        const categoryName = (s.categoryName || sizeCode).trim();
        const catKey = `${sizeCode.toUpperCase()}::${categoryName.toLowerCase()}`;

        termTotal += total;
        termAvailable += available;
        termOccupied += occupied;

        mergeCategoryMap(termCategoryMap, {
          key: catKey,
          size: sizeCode,
          categoryName,
          colorCode: s.colorCode,
          total,
          occupied,
          available,
          other: 0,
        });
      }
    }

    const sortedTermCategories = sortCategories(
      Array.from(termCategoryMap.values()),
    );
    for (const cat of sortedTermCategories) {
      mergeCategoryMap(counterEntry.categoryMap, cat);
    }

    counterEntry.total += termTotal;
    counterEntry.occupied += termOccupied;
    counterEntry.available += termAvailable;
    counterEntry.other += termOther;
    counterEntry.terminals.push({
      terminalId: terminal.terminalId,
      terminalCode: code,
      counterKey,
      total: termTotal,
      occupied: termOccupied,
      available: termAvailable,
      other: termOther,
      categories: sortedTermCategories,
    });

    grandTotal += termTotal;
    grandOccupied += termOccupied;
    grandAvailable += termAvailable;
    grandOther += termOther;
  });

  const counters: CounterBreakdownItem[] = Array.from(counterMap.values())
    .sort((a, b) =>
      a.counterKey.localeCompare(b.counterKey, undefined, {
        numeric: true,
        sensitivity: "base",
      }),
    )
    .map((c) => ({
      counterKey: c.counterKey,
      label: `Counter ${c.counterKey}`,
      total: c.total,
      occupied: c.occupied,
      available: c.available,
      other: c.other,
      categories: sortCategories(Array.from(c.categoryMap.values())),
      terminals: c.terminals,
    }));

  occupiedLockers.sort((a, b) => {
    const counterCmp = a.counterKey.localeCompare(b.counterKey);
    if (counterCmp !== 0) return counterCmp;
    const termCmp = a.terminalCode.localeCompare(b.terminalCode, undefined, {
      numeric: true,
      sensitivity: "base",
    });
    if (termCmp !== 0) return termCmp;
    return a.lockerName.localeCompare(b.lockerName, undefined, {
      numeric: true,
      sensitivity: "base",
    });
  });

  return {
    total: grandTotal,
    occupied: grandOccupied,
    available: grandAvailable,
    other: grandOther,
    counters,
    occupiedLockers,
    fetchedAt: Date.now(),
  };
}
