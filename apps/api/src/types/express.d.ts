declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth. Every data query must be scoped to this id. */
      user?: { id: string };
      /** Parsed, validated query string / params (set by validate()). */
      validated?: { query?: unknown; params?: unknown };
    }
  }
}
export {};
