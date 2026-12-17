import { esc } from '../ui.js';
export const badgeChips = (b = []) => b.map((x) => `<span class="chip warn" title="Recognition badge">${esc(x.label)}</span>`).join('');
