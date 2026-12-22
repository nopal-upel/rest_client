import { dispatch, initSync } from "./generated/api.js";
import module from "./generated/api_bg.wasm";
import { handle } from "./api.js";

initSync({ module });

export default {
  fetch(request, env, ctx) {
    return handle(request, env, ctx, dispatch);
  },
};
