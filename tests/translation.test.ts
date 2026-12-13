import assert from "node:assert/strict";
import test from "node:test";
import { AIMessage } from "@langchain/core/messages";
import { StringPromptValue } from "@langchain/core/prompt_values";
import { RunnableLambda, RunnableSequence } from "@langchain/core/runnables";
import {
  parser,
  prompt,
  translationChains,
  translationInput,
  type TranslationModel,
} from "../src/chains/translation.js";
import { offlineModel } from "../src/offline.js";
import { gateTicket, tickets } from "../src/tickets.js";

test("format 返回字符串，invoke 生成保留相同正文的 PromptValue", async () => {
  const input = translationInput(gateTicket.text);
  const value = await prompt.invoke(input);
  assert.ok(value instanceof StringPromptValue);
  assert.equal(value.toString(), await prompt.format(input));
  assert.ok(value.toString().includes(gateTicket.text));
  assert.ok(value.toString().includes("keywords"));
});

test("创建链时不调用模型，三种执行方式每次只调用一次", async () => {
  const seen: string[] = [];
  const spy: TranslationModel = RunnableLambda.from((input) => {
    seen.push(input.toString());
    return offlineModel.invoke(input);
  });
  const { manual, sequence, piped } = translationChains(spy);
  assert.equal(seen.length, 0);
  assert.ok(RunnableSequence.isRunnableSequence(piped));
  const input = translationInput(gateTicket.text);
  const result = await manual(input);
  assert.deepEqual(await sequence.invoke(input), result);
  assert.deepEqual(await piped.invoke(input), result);
  assert.equal(seen.length, 3);
  assert.equal(new Set(seen).size, 1);
  assert.deepEqual(result.keywords, ["reservation", "charge", "entry"]);
});

test("回放按正文匹配，乱序或重复请求不会错位，陌生文本明确拒绝", async () => {
  const { piped } = translationChains(offlineModel);
  const inputs = [...tickets].reverse().map((t) => translationInput(t.text));
  const results = await piped.batch([
    ...inputs,
    translationInput(gateTicket.text),
  ]);
  assert.deepEqual(
    results.map((r) => r.keywords[0]),
    ["change", "cancellation", "reservation", "reservation"],
  );
  await assert.rejects(
    piped.invoke(translationInput("还没有对应的样本")),
    /没有匹配的离线译文/,
  );
});

test("结构化解析拒绝坏 JSON、缺少关键词、空译文和额外字段", async () => {
  for (const raw of [
    "invalid",
    '{"translation":"ok","keywords":["a","b"]}',
    '{"translation":" ","keywords":["a","b","c"]}',
    '{"translation":"ok","keywords":["a","b","c"],"extra":true}',
  ]) {
    await assert.rejects(parser.invoke(new AIMessage(raw)));
  }
  assert.throws(() => translationInput("  "));
});
