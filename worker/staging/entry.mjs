import legacy from "./worker.mjs";
import {fullTestWebhook} from "./test_webhook.js";

export default {
  fetch(request, env, ctx) {
    if (new URL(request.url).pathname === "/test/telegram" && env.FULL_TEST_INVITES?.trim())
      return fullTestWebhook(request, env);
    return legacy.fetch(request, env, ctx);
  },
  scheduled(event, env, ctx) {
    return legacy.scheduled(event, env, ctx);
  }
};
