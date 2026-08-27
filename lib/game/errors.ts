export type GameErrorCode =
  | "UNAUTHENTICATED"
  | "BAD_REQUEST"
  | "INSUFFICIENT_FUNDS"
  | "ALREADY_YOURS"
  | "BEATEN_TO_IT"
  | "PRICE_CHANGED"
  | "NO_ACTIVE_ROUND"
  | "ROUND_FINISHED"
  | "ILLEGAL_ACTION";

export class GameError extends Error {
  constructor(
    readonly code: GameErrorCode,
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "GameError";
  }
}

export function gameErrorResponse(err: unknown) {
  if (err instanceof GameError) {
    return Response.json(
      { error: err.code, message: err.message },
      { status: err.status },
    );
  }
  console.error("unhandled route error", err);
  return Response.json(
    { error: "INTERNAL", message: "Something went wrong." },
    { status: 500 },
  );
}
