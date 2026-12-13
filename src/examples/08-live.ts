import "dotenv/config";
import { ChatOpenAI } from "@langchain/openai";
import { createHistoryChain } from "../chains/history.js";
import { createWorkflow } from "../chains/workflow.js";
import { gateTicket } from "../tickets.js";

const apiKey = process.env.OPENAI_API_KEY?.trim();
const mode = process.argv[2] ?? "workflow";

if (mode !== "history" && mode !== "workflow") {
  console.error("请选择 pnpm run live 或 pnpm run live:history。");
  process.exitCode = 1;
} else if (!apiKey) {
  console.error(
    "请为 live 配置 OPENAI_API_KEY。离线体验请运行 pnpm run workflow。",
  );
  process.exitCode = 1;
} else {
  const model = new ChatOpenAI({
    model: process.env.MODEL_NAME || "qwen-plus",
    apiKey,
    temperature: 0,
    timeout: 30_000,
    maxRetries: 0,
    configuration: {
      baseURL:
        process.env.OPENAI_BASE_URL ||
        "https://dashscope.aliyuncs.com/compatible-mode/v1",
    },
  });
  try {
    if (mode === "history") {
      // 显式选择历史实验才会请求两轮。顺序执行，保证第二轮能读到第一轮。
      const chat = createHistoryChain(model);
      const session = { configurable: { sessionId: "demo" } };
      for (const question of [
        "预约 P-1024 无法入场。",
        "我的预约编号是什么？",
      ]) {
        console.log(question, await chat.invoke({ question }, session));
      }
    } else {
      console.log(await createWorkflow(model).invoke(gateTicket));
    }
  } catch {
    console.error("生成失败，请检查服务地址、模型权限及返回格式。");
    process.exitCode = 1;
  }
}
