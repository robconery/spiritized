import handler from "vinext/server/fetch-handler";
import { wire } from "../wiring";

export * from "vinext/server/fetch-handler";

/** The Worker: vinext answers requests, and every five minutes the timer catches up with Square and QuickBooks. */
export default {
  ...handler,
  async scheduled() {
    await wire().checkConnections.execute({ limit: 20 });
  },
};
