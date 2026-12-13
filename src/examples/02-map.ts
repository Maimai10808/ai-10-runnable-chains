import { analyze, inspect, normalize } from "../chains/analysis.js";
import { gateTicket } from "../tickets.js";

const input = { ...gateTicket, text: "  " + gateTicket.text + "  " };
console.log("调用前", input);
console.log("Map", await inspect.invoke(input));
console.log("assign", await analyze.invoke(input));

// 对象简写会变成 RunnableMap，其中的普通函数会变成 RunnableLambda。
const compact = normalize.pipe({
  number: (ticket) => ticket.id,
  length: (ticket) => Array.from(ticket.text).length,
});
console.log("对象简写", await compact.invoke(input));
