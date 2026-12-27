import { Share } from "./component";

export * from "./component";
export { codeOf } from "./code";
if (!customElements.get("cd-share")) customElements.define("cd-share", Share);
