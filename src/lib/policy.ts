/**
 * Owner-approved policy text is configurable. Until the owner sets it, pages say so instead of inventing terms.
 * Never hardcode refund periods, response times or retention promises here.
 */
export const policy = {
  refund: process.env.NEXT_PUBLIC_POLICY_REFUND_TEXT?.trim() ?? "",
  supportHours: process.env.NEXT_PUBLIC_POLICY_SUPPORT_HOURS?.trim() ?? "",
};
export const PENDING = "The business has not published this policy yet. It will be added here before payments are switched on.";
