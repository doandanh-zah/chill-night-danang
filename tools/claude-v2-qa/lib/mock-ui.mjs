export const escapeHtml = (value) => String(value);
export class GameplayUI { constructor() { this.openNow = false; this.feedbacks = []; } feedback(r) { this.feedbacks.push(r); } open() { this.openNow = true; } close() { this.openNow = false; } update() {} dispose() {} }
