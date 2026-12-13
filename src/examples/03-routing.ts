import { ZodError } from "zod";
import { triage } from "../chains/routing.js";
import { tickets } from "../tickets.js";

const words = process.argv.slice(2).filter((word) => word !== "--");
const items = words.length
  ? [{ id: "P-9000", text: words.join(" ") }]
  : tickets;

for (const item of items) {
  console.log(item.text);
  try {
    console.log(await triage.invoke(item));
  } catch (error) {
    if (!(error instanceof ZodError)) throw error;
    console.error("请提供 1 到 500 个字符的工单正文。");
    process.exitCode = 1;
  }
}
