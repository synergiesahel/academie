/**
 * Interface · badge
 * Pastille colorée de statut (Vert, Orange, Rouge…).
 */
export const pill = (f) => (f ? `<span class="pill ${f}">${f}</span>` : `<span class="muted">–</span>`);
