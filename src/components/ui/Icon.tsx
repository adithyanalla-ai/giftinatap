/** One lightweight line-icon set (24px grid, 1.6 stroke, currentColor) used across navigation, menus and dashboards. Decorative: always aria-hidden. */
const P: Record<string, React.ReactNode> = {
  user: <><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20c.8-3.6 3.8-5.4 7.5-5.4s6.7 1.8 7.5 5.4" /></>,
  home: <><path d="M4 11l8-6.5L20 11" /><path d="M6 9.5V19h12V9.5" /></>,
  gift: <><rect x="4" y="9" width="16" height="11" rx="1.5" /><path d="M3 9h18v3H3zM12 9v11" /><path d="M12 9S9.5 9 8.5 7.5 9 4.5 10.5 5 12 9 12 9zm0 0s2.5 0 3.5-1.5S15 4.5 13.5 5 12 9 12 9z" /></>,
  draft: <><path d="M5 19l1-4L16.5 4.5a1.8 1.8 0 012.5 0l.5.5a1.8 1.8 0 010 2.5L9 18z" /><path d="M14.5 6.5l3 3M5 19l4-1" /></>,
  pack: <><path d="M12 3l8 4v10l-8 4-8-4V7z" /><path d="M4 7l8 4 8-4M12 11v10" /></>,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.4 2.4 3.6 5.2 3.6 8.5S14.4 18.1 12 20.5C9.6 18.1 8.4 15.3 8.4 12S9.6 5.9 12 3.5z" /></>,
  image: <><rect x="3.5" y="5" width="17" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M4 17l5-4.5 3.5 3 3-2.5 4.5 4" /></>,
  video: <><rect x="3.5" y="6" width="12.5" height="12" rx="2" /><path d="M16 10.5l4.5-2.5v8L16 13.5" /></>,
  audio: <><path d="M4 10v4h3l5 4V6L7 10z" /><path d="M15.5 9.5a3.5 3.5 0 010 5M18 7a7 7 0 010 10" /></>,
  receipt: <><path d="M6 3.5h12v17l-2.2-1.4-1.9 1.4-1.9-1.4-1.9 1.4-1.9-1.4L6 20.5z" /><path d="M9 8.5h6M9 12h6M9 15.5h3" /></>,
  invoice: <><path d="M7 3.5h7l4 4V20.5H7z" /><path d="M14 3.5v4h4M9.5 12h5M9.5 15.5h5" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 3.5v2.2M12 18.3v2.2M20.5 12h-2.2M5.7 12H3.5M18 6l-1.6 1.6M7.6 16.4L6 18M18 18l-1.6-1.6M7.6 7.6L6 6" /></>,
  shield: <><path d="M12 3.5l7 2.8v5.4c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6.3z" /><path d="M9 12l2.2 2.2L15.5 10" /></>,
  help: <><circle cx="12" cy="12" r="8.5" /><path d="M9.7 9.6a2.4 2.4 0 114 1.7c-.9.8-1.7 1.2-1.7 2.4M12 16.8v.2" /></>,
  logout: <><path d="M10 4.5H6.5A1.5 1.5 0 005 6v12a1.5 1.5 0 001.5 1.5H10" /><path d="M14 8l4 4-4 4M18 12H9.5" /></>,
  admin: <><path d="M12 3.5l7 2.8v5.4c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6.3z" /><path d="M12 9v4M12 15.6v.2" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  grid: <><rect x="4" y="4" width="6.5" height="6.5" rx="1.2" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2" /></>,
  list: <><path d="M8.5 6.5H20M8.5 12H20M8.5 17.5H20" /><circle cx="4.7" cy="6.5" r=".6" /><circle cx="4.7" cy="12" r=".6" /><circle cx="4.7" cy="17.5" r=".6" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></>,
  download: <><path d="M12 4v11M7.5 11L12 15.5 16.5 11M5 19.5h14" /></>,
  upload: <><path d="M12 15.5V4.5M7.5 9L12 4.5 16.5 9M5 19.5h14" /></>,
  chevron: <><path d="M7 10l5 5 5-5" /></>,
  menu: <><path d="M4 8h16M4 16h16" /></>,
  close: <><path d="M6 6l12 12M18 6L6 18" /></>,
  mic: <><rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v2.5" /></>,
  sparkle: <><path d="M12 4l1.8 4.8L18.5 10.5l-4.7 1.7L12 17l-1.8-4.8L5.5 10.5l4.7-1.7zM18.5 16.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" /></>,
};
export type IconName = keyof typeof P;
export function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{P[name]}</svg>;
}
