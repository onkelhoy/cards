import { Table } from "./component";

export * from "./component";

if (!customElements.get("cd-table")) customElements.define("cd-table", Table);
