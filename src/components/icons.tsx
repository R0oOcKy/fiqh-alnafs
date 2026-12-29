/** Small inline stroke icons (no icon library). */
export const Icon = {
  Sidebar: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="2" y="3" width="12" height="10" rx="2" />
      <path d="M9.5 3v10" />
    </svg>
  ),
  Chevron: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 6l4 4 4-4" />
    </svg>
  ),
  ChevronLeft: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M10 4L6 8l4 4" />
    </svg>
  ),
  Search: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5L14 14" />
    </svg>
  ),
  ExpandAll: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M5 6l3-3 3 3M5 10l3 3 3-3" />
    </svg>
  ),
  CollapseAll: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M5 3l3 3 3-3M5 13l3-3 3 3" />
    </svg>
  ),
  Page: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 2h5l3 3v9H4z" />
      <path d="M9 2v3h3" />
    </svg>
  ),
  Close: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  ),
  Plus: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 3v10M3 8h10" />
    </svg>
  ),
  Minus: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 8h10" />
    </svg>
  ),
  Fit: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" />
    </svg>
  ),
  Check: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 8.5l3 3 6-7" />
    </svg>
  ),
  Dots: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="3" cy="8" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="13" cy="8" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  ),
  Play: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 3l9 5-9 5z" />
    </svg>
  ),
  Diamond: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 2l6 6-6 6-6-6z" />
    </svg>
  ),
  Sliders: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2 4h12M4 8h8M6 12h4" />
    </svg>
  ),
  Download: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 2v8M5 7l3 3 3-3M3 13h10" />
    </svg>
  ),
  External: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M9 3h4v4M13 3L7.5 8.5M12 9.5V13H3V4h3.5" />
    </svg>
  ),
  Fullscreen: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />
    </svg>
  ),
  Help: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.5" />
      <path d="M6.2 6.2a1.9 1.9 0 0 1 3.6.7c0 1.3-1.8 1.6-1.8 2.8" />
      <path d="M8 11.6v.1" />
    </svg>
  ),
  /** the glossary: an open book */
  Book: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 4.2C6.6 3.2 4.6 2.8 2.5 3v9.2c2.1-.2 4.1.2 5.5 1.2 1.4-1 3.4-1.4 5.5-1.2V3c-2.1-.2-4.1.2-5.5 1.2z" />
      <path d="M8 4.2v9.2" />
    </svg>
  ),
  /** «نسخ كل الملاحظات»: two sheets */
  Copy: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="5.5" y="5.5" width="8" height="8.5" rx="1.5" />
      <path d="M10.5 3.5V3A1.5 1.5 0 0 0 9 1.5H4A1.5 1.5 0 0 0 2.5 3v6.5A1.5 1.5 0 0 0 4 11h1.5" />
    </svg>
  ),
  /** the feedback form: a speech bubble */
  Message: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.5 3.5h11v7.5H7l-3 2.5V11H2.5z" />
      <path d="M5 6.5h6M5 8.5h4" />
    </svg>
  ),
  /** iOS's share sheet, in the help's install line */
  Share: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 10V2M5 4.5L8 1.5l3 3" />
      <path d="M3.5 7.5v6h9v-6" />
    </svg>
  ),
  Eye: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" />
      <circle cx="8" cy="8" r="2" />
    </svg>
  ),
};
