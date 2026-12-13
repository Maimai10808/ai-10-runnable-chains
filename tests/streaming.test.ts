import assert from "node:assert/strict";
import test from "node:test";
import { incremental, buffered, structured } from "../src/chains/streaming.js";
import { translationInput } from "../src/chains/translation.js";
import { gateTicket } from "../src/tickets.js";

const input = translationInput(gateTicket.text);

async function collect<T>(stream: AsyncIterable<T>) {
  const chunks: T[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  return chunks;
}

test("逐块文本经过普通 Lambda 后只输出一次，合并内容一致", async () => {
  const pieces = await collect(await incremental.stream(input));
  const whole = await collect(await buffered.stream(input));
  assert.deepEqual(pieces, ["请先", "核验", "入场权限。"]);
  assert.deepEqual(whole, [pieces.join("")]);
});

test("结构化解析器在 JSON 完整后输出一个通过校验的对象", async () => {
  const cards = await collect(await structured.stream(input));
  assert.equal(cards.length, 1);
  assert.deepEqual(cards[0]?.keywords, ["reservation", "charge", "entry"]);
});
