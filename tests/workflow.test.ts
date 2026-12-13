import assert from "node:assert/strict";
import test from "node:test";
import { RunnableLambda } from "@langchain/core/runnables";
import { ChatOpenAI } from "@langchain/openai";
import { ZodError } from "zod";
import type { TranslationModel } from "../src/chains/translation.js";
import { createWorkflow } from "../src/chains/workflow.js";
import { offlineModel } from "../src/offline.js";
import { gateTicket, tickets } from "../src/tickets.js";

test("非法工单在分流前停止，不调用模型", async () => {
  let calls = 0;
  const spy: TranslationModel = RunnableLambda.from((input) => {
    calls++;
    return offlineModel.invoke(input);
  });
  const chain = createWorkflow(spy);
  await assert.rejects(
    chain.invoke({ id: "bad", text: gateTicket.text }),
    ZodError,
  );
  await assert.rejects(chain.invoke({ id: "P-1", text: "  " }), ZodError);
  assert.equal(calls, 0);
});

test("批量工单的路由结果、译文和原始编号保持对应", async () => {
  const result = await createWorkflow(offlineModel).batch(tickets, {
    maxConcurrency: 2,
  });
  assert.deepEqual(
    result.map(({ dispatch, english }) => [
      dispatch.id,
      dispatch.queue,
      english.keywords[0],
    ]),
    [
      ["P-1024", "gate", "reservation"],
      ["P-2048", "billing", "cancellation"],
      ["P-4096", "support", "change"],
    ],
  );
});

test("回放 Chat Completions HTTP 响应，确认只发送正文和格式说明", async () => {
  const english = {
    translation: "I paid but cannot enter the garage.",
    keywords: ["payment", "garage", "entry"],
  };
  const requests: string[] = [];
  const model = new ChatOpenAI({
    model: "qwen-plus",
    apiKey: "offline",
    maxRetries: 0,
    configuration: {
      baseURL: "https://example.invalid/v1",
      fetch: async (_url, init) => {
        requests.push(String(init?.body));
        return Response.json({
          id: "fixture",
          object: "chat.completion",
          created: 1,
          model: "qwen-plus",
          choices: [
            {
              index: 0,
              finish_reason: "stop",
              message: { role: "assistant", content: JSON.stringify(english) },
            },
          ],
        });
      },
    },
  });
  const card = await createWorkflow(model).invoke(gateTicket);
  assert.deepEqual(card.english, english);
  assert.equal(card.dispatch.queue, "gate");
  assert.equal(requests.length, 1);
  const body = requests.join("");
  assert.ok(body.includes(gateTicket.text));
  assert.ok(body.includes("keywords"));
  assert.ok(!body.includes(gateTicket.id));
  assert.ok(!body.includes(card.dispatch.action));
});
