/**
 * Files offered beside the «تحميل الكل» ZIPs that are not a lecture's PDF (owner, 2026-12-14):
 * «معجم فقه النفس», the collected texts of the course, with its contents pages.
 * The file ships with the site under public/files/ (3 MB), so it needs no PDF store.
 */
export interface ExtraDownload {
  /** stable id, also the last part of the analytics path */
  key: string;
  /** address on the site */
  href: string;
  /** the name the browser saves the file under */
  saveAs: string;
  bytes: number;
  pages: number;
}

export const EXTRA_DOWNLOADS: Record<string, ExtraDownload[]> = {
  "fiqh-nafs": [
    {
      key: "mujam",
      href: "/files/mujam-fiqh-alnafs.pdf",
      saveAs: "معجم فقه النفس من القرآن والسنة النبوية وآثار خير القرون ومن بعدهم.pdf",
      bytes: 3181877,
      pages: 264,
    },
  ],
};

export const extraDownloadsOf = (map: string): ExtraDownload[] => EXTRA_DOWNLOADS[map] ?? [];
