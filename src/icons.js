const ICON_PATHS = {
  alignLeft: "M4 6h16M4 12h10M4 18h13",
  alignCenter: "M4 6h16M7 12h10M5.5 18h13",
  alignRight: "M4 6h16M10 12h10M7 18h13",
  bold: "M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7.5a3.5 3.5 0 0 1 0 7H7z",
  italic: "M10 5h8M6 19h8M14 5l-4 14",
  underline: "M7 4v7a5 5 0 0 0 10 0V4M5 20h14",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
  exit: "M10 4H5v16h5M10 12h10M16 8l4 4-4 4",
  plus: "M12 5v14M5 12h14",
  table: "M4 5h16v14H4zM4 10h16M4 15h16M10 5v14",
  spinner: "M12 3a9 9 0 1 0 9 9",
  alert: "M12 3a9 9 0 1 1 0 18a9 9 0 0 1 0-18zM12 8v5M12 16.5v.01",
};

export function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON_PATHS[name]}"/></svg>`;
}
