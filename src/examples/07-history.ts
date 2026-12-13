import { createHistoryChain } from "../chains/history.js";

const chain = createHistoryChain();
const recall = "我的预约编号是什么？";

async function ask(sessionId: string, question: string) {
  const answer = await chain.invoke(
    { question },
    { configurable: { sessionId } },
  );
  console.log(`[${sessionId}] ${question} → ${answer}`);
}

await ask("A", "预约 P-1024 无法入场。");
await ask("A", recall);
await ask("B", recall);
await ask("B", "请查询预约 P-2048。");
await ask("A", recall);
await ask("B", recall);
