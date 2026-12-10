const EASTERN = "٠١٢٣٤٥٦٧٨٩";

/** Western digits -> Eastern Arabic digits for display. Files keep Western digits. */
export function toArabicDigits(value: number | string): string {
  return String(value).replace(/[0-9]/g, (d) => EASTERN[Number(d)]);
}

/** Dotted numbering like "4.1.2" -> "٤.١.٢". */
export function arabicNumbering(num: string): string {
  return toArabicDigits(num);
}
