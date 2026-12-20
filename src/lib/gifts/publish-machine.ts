/**
 * Publishing state machine. Pure and exhaustively tested.
 * The ONLY way to reach "published" is a `SERVER_CONFIRMED` event carrying a server response.
 * A client payment callback (`PAYMENT_CLIENT_DONE`) can never publish; it only moves to "verifying".
 */
export type PublishState =
  | { s: "editing" }
  | { s: "validating" }
  | { s: "invalid"; problems: string[] }
  | { s: "review" }
  | { s: "unavailable"; capability: string }
  | { s: "awaiting_payment" }
  | { s: "paying" }
  | { s: "verifying" }
  | { s: "publishing" }
  | { s: "failed"; error: string; retryTo: "review" | "awaiting_payment" | "verifying" | "publishing" }
  | { s: "published"; url: string };

export type PublishEvent =
  | { t: "VALIDATE" }
  | { t: "VALID" }
  | { t: "INVALID"; problems: string[] }
  | { t: "CONFIRM"; capsOk: boolean; capability?: string; paymentRequired: boolean }
  | { t: "PAY" }
  | { t: "PAYMENT_CLIENT_DONE" }
  | { t: "PAYMENT_FAILED"; error: string }
  | { t: "SERVER_VERIFIED" }
  | { t: "SERVER_CONFIRMED"; url: string }
  | { t: "SERVER_ERROR"; error: string }
  | { t: "RETRY" }
  | { t: "EDIT" };

export const initialPublish: PublishState = { s: "editing" };

export function publishReducer(st: PublishState, ev: PublishEvent): PublishState {
  switch (ev.t) {
    case "EDIT": return st.s === "published" ? st : { s: "editing" };
    case "VALIDATE": return st.s === "editing" || st.s === "invalid" ? { s: "validating" } : st;
    case "INVALID": return st.s === "validating" ? { s: "invalid", problems: ev.problems } : st;
    case "VALID": return st.s === "validating" ? { s: "review" } : st;
    case "CONFIRM":
      if (st.s !== "review") return st;
      if (!ev.capsOk) return { s: "unavailable", capability: ev.capability ?? "publishing" };
      return ev.paymentRequired ? { s: "awaiting_payment" } : { s: "publishing" };
    case "PAY": return st.s === "awaiting_payment" ? { s: "paying" } : st;
    case "PAYMENT_FAILED": return st.s === "paying" ? { s: "failed", error: ev.error, retryTo: "awaiting_payment" } : st;
    case "PAYMENT_CLIENT_DONE": return st.s === "paying" ? { s: "verifying" } : st; // never publishes
    case "SERVER_VERIFIED": return st.s === "verifying" ? { s: "publishing" } : st;
    case "SERVER_CONFIRMED": return st.s === "publishing" && ev.url ? { s: "published", url: ev.url } : st;
    case "SERVER_ERROR": {
      if (st.s === "verifying") return { s: "failed", error: ev.error, retryTo: "verifying" };
      if (st.s === "publishing") return { s: "failed", error: ev.error, retryTo: "publishing" };
      return st;
    }
    case "RETRY": return st.s === "failed" ? { s: st.retryTo } as PublishState : st;
    default: return st;
  }
}
