import { ICONS, type IconName } from "./generated/icons.js";

export function icon(name: IconName, className = "size-3.5"): string {
  return `<svg class="${className} shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
}
