/**
 * Safely parses a UTC timestamp string from the backend into a Date object.
 */
export function parseUTCToDate(
  dateInput: string | Date | number | undefined | null,
): Date | null {
  if (!dateInput) return null;
  if (dateInput instanceof Date) {
    return isNaN(dateInput.getTime()) ? null : dateInput;
  }
  if (typeof dateInput === "number") {
    const d = new Date(dateInput);
    return isNaN(d.getTime()) ? null : d;
  }

  let str = dateInput.trim();
  if (!str) return null;

  if (
    !str.includes("Z") &&
    !/[+-]\d{2}(:\d{2})?$/.test(str) &&
    !/ \d{4}$/.test(str)
  ) {
    str = str.replace(" ", "T");
    if (str.includes("T")) {
      str += "Z";
    }
  }

  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Formats a timestamp in Indian Standard Time (Asia/Kolkata) as "05 Dec, 05:20 PM".
 */
export function formatISTDateTime(
  dateInput: string | Date | number | undefined | null,
): string {
  const d = parseUTCToDate(dateInput);
  if (!d) return "—";

  const datePart = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
  })
    .format(d)
    .replace(/-/g, " ");

  const timePart = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);

  return `${datePart}, ${timePart}`;
}

/**
 * Formats duration in minutes to a readable string like "2h 15m" or "45m".
 */
export function formatMinutes(minutes: number | undefined | null): string {
  if (minutes == null || isNaN(minutes) || minutes <= 0) return "0m";
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}
