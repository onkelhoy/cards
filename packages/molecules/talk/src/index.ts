import { Talk } from "./component";

export * from "./component";
if (!customElements.get("cd-talk")) customElements.define("cd-talk", Talk);
