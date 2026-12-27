export class DataRequestError extends Error {
  constructor(
    readonly kind: "denied" | "temporary" | "unexpected" | "duplicate",
    readonly code?: string,
  ) {
    super(kind);
  }
}
