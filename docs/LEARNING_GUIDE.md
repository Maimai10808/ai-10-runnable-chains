# 源码课 10 · 从逐步调用到组装链

**先猜输出。** 用户说「预约已扣款，但无法入场」。系统同时认出扣款和入场两个问题，会返回两个队列吗？如果只给客服看一个处理建议，还能保留英文译文吗？运行 `pnpm run workflow`，再回来看下面这张图。

```mermaid
flowchart TD
  T["Ticket · id, text"] --> V["normalize · 校验与去除空白"]
  V --> M["RunnableMap · 两个分支读同一张工单"]
  M --> A["dispatch · 识别入场与支付信号"]
  A --> B["Branch · 选队列"]
  B --> C["Router · 生成处理建议"]
  C --> D["Pick · id, queue, action"]
  M --> E["english · 准备翻译指令和正文"]
  E --> F["Prompt → Model → Parser"]
  F --> G["translation, keywords"]
  G --> H["客服卡片 · dispatch, english"]
  D --> H
```

规则分支决定工单流向，翻译分支提供英文信息。它们共享校验后的对象，互不依赖。AI-09 的模板、AI-08 的解析器在这里都能作为 Runnable 使用。AI-06 的会话记忆单独在实验 07 复习。

## 01 同一件事的三种写法

先打开 [01-compare.ts](../src/examples/01-compare.ts)，沿着 [translation.ts](../src/chains/translation.ts) 看三次 await 和两条链，再读 [offline.ts](../src/offline.ts)。运行 `pnpm run compare`。

```ts
const { manual, sequence, piped } = translationChains(offlineModel);
const input = translationInput(gateTicket.text);

await manual(input);
await sequence.invoke(input);
await piped.invoke(input);
```

这三次运行共触发三次本地模型回放。组装链本身没有请求模型。只需要一个结果时选一种写法即可。在 [translation.test.ts](../tests/translation.test.ts) 中，spy 记录了调用次数和模型实际收到的文本。

| 调用               | 上一步交给它什么     | 下一步拿到什么                                        |
| ------------------ | -------------------- | ----------------------------------------------------- |
| `translationInput` | 工单正文             | 经校验的 text 与由 Zod 结构得到的 format_instructions |
| `prompt.format`    | 模板变量             | 普通字符串，供手动写法使用                            |
| `prompt.invoke`    | 相同模板变量         | StringPromptValue，供链式写法使用                     |
| `model.invoke`     | 字符串或 PromptValue | 带 JSON 文本的 AIMessage                              |
| `parser.invoke`    | 消息                 | 译文及恰好三个非空关键词组成的对象                    |

要点有三处。

1. `invoke` 在 JavaScript 中是异步调用。`await` 等待一个最终结果。在本实验里，PromptValue 的 `toString()` 与 `format()` 内容相同，类型不同。
2. [RunnableSequence](https://reference.langchain.com/javascript/langchain-core/runnables/RunnableSequence) 让后一步消费前一步的结果。`prompt.pipe(model).pipe(parser)` 可复用中间链，`RunnableSequence.from([...])` 适合一眼查看完整顺序。两种写法都要检查节点类型是否兼容。
3. `parser.getFormatInstructions()` 用于提示模型，`parser.invoke` 才执行解析和校验。试把样例里的三个关键词改为两个，观察提示能否替代校验。Zod 可以约束结构和长度，翻译准确度仍要另外评估。

**练习**。在 [tickets.ts](../src/tickets.ts) 新增一张工单。`route` 可以按规则分流，`workflow` 需要同时在 [offline.ts](../src/offline.ts) 添加相应译文。这样可以看清哪些能力来自模型回放。

## 02 一张工单派生多个字段

运行 `pnpm run map`，对照 [analysis.ts](../src/chains/analysis.ts)。

- [RunnableLambda](https://reference.langchain.com/javascript/langchain-core/runnables/RunnableLambda) 把普通函数包装成节点。本例的 normalize 先校验编号和正文，去除首尾空白。
- [RunnableMap](https://reference.langchain.com/javascript/langchain-core/runnables/RunnableMap) 把同一份输入交给多个节点，等待各项结果，再按键组合。异步任务可以重叠执行，CPU 密集计算不会因此自动获得多个线程。
- [RunnablePassthrough](https://reference.langchain.com/javascript/langchain-core/runnables/RunnablePassthrough) 返回它当前收到的值。实验刻意把输入正文两边加空格。original 中空格已经消失，因为前一步做了 trim。要保留调用前的原始输入，就在清洗前分流。
- `RunnablePassthrough.assign` 展开原对象并合并派生字段。如果输出重用了已有键，后写入的值会覆盖原字段。一次 assign 的各项看到同一份输入，所以先算 queue 再依赖 queue 算 action 时要分两步。

```ts
// Map 明确列出保留的值
const nested = { original: { id, text }, blocked: true, billing: true };

// assign 在当前对象上扩展
const flat = { id, text, blocked: true, billing: true };
```

`normalize.pipe({ number: t => t.id, ... })` 是对象简写。SDK 对作为 Runnable 传入的普通函数和对象分别执行 Lambda 与 Map 转换。不要从外层闭包抓一张固定工单，当前节点的参数才对应这次调用。

## 03 先决定优先级，再按名字分发

运行 `pnpm run route`，阅读 [routing.ts](../src/chains/routing.ts)。

| 编号   | blocked | billing | queue   | 为什么                                     |
| ------ | ------- | ------- | ------- | ------------------------------------------ |
| P-1024 | true    | true    | gate    | 入场优先，给闸机处理器的输入仍保留扣款信号 |
| P-2048 | false   | true    | billing | 只有退款相关信息                           |
| P-4096 | false   | false   | support | 两个条件都未命中                           |

[RunnableBranch](https://reference.langchain.com/javascript/langchain-core/runnables/RunnableBranch) 按先后检查条件，第一项命中后停止检查。讲义中的正数、负数、偶数按这个顺序排列，4 先走正数，0 才走偶数。这里换成更容易观察的业务冲突。如果把 billing 条件移到第一行，哪条测试会失败？

`RouterRunnable` 需要 `{ key, input }`。key 决定选哪个处理器，只有 input 传给该处理器。没有注册的 key 会导致失败。`RunnablePick` 在输出前只保留 id、queue 和 action。它只负责选取字段，缺字段校验由业务层承担。

这里只有演示文本匹配。比如「并未扣款」也会匹配「扣款」，队列建议不代表真实订单、支付或闸机状态。改变真实业务状态前还要由后端查询订单、校验权限和处理重复请求。

## 04 多份输入与数组节点

运行 `pnpm run batch`。打开 [04-batch.ts](../src/examples/04-batch.ts) 和 [routing.test.ts](../tests/routing.test.ts)。

| 调用                                                  | 输入含义                                         | 输出                   |
| ----------------------------------------------------- | ------------------------------------------------ | ---------------------- |
| `triage.invoke(ticket)`                               | 一张工单                                         | 一个处理建议           |
| `triage.batch(tickets, options)`                      | 从外部提交多张工单                               | 顺序对应的处理建议数组 |
| `new RunnableEach({ bound: triage }).invoke(tickets)` | 这一节点接收一个数组，适合上游输出就是数组的情况 | 对每个元素运行绑定的链 |
| `map.invoke(ticket)`                                  | 一张工单交给多个分支                             | 包含多个结果的对象     |

[默认 batch 行为](https://reference.langchain.com/javascript/langchain-core/runnables/Runnable/batch)允许子类重写。这个版本的 Sequence 逐阶段调用每一步的 batch。Each 的内部会委托给 bound.batch。实验的 maxConcurrency 为 2，测试通过计数器验证独立 Lambda 同时进行的任务峰值为 2。不要据此推断整张嵌套链只有两个外部请求。

实验还在校验节点演示 `{ returnExceptions: true }`。三条输入中第二条正文为空，输出为 `["P-1024", "拒绝空正文", "P-17"]`。先按位置处理错误，再把合法项交给后续节点。整条批处理失败不会自动撤销已完成的外部写入。

## 05 为什么 stream 只收到一次

运行 `pnpm run stream`，看 [streaming.ts](../src/chains/streaming.ts) 和 [streaming.test.ts](../tests/streaming.test.ts)。

| 上游回放         | 下游                               | 实测收到                       |
| ---------------- | ---------------------------------- | ------------------------------ |
| 三个文本块       | StringOutputParser                 | 「请先」「核验」「入场权限。」 |
| 同样的三个文本块 | StringOutputParser 后接普通 Lambda | 「请先核验入场权限。」         |
| 三段 JSON        | StructuredOutputParser             | 一个完成校验的对象             |

[stream](https://reference.langchain.com/javascript/langchain-core/runnables/Runnable/stream) 返回可以异步迭代的结果。Sequence 内部把各节点的 transform 接起来。一个普通的 `text => text` 在本例中会先收齐上游内容，再调用函数。它没有改变文字，却改变了用户何时看到文字。模拟的 chunk 是人为分块，不能当作模型 token 计数。

**练习**。删除 buffered 尾部的 Lambda，重新看输出块数。给 Next.js 写流式接口时，可以把增量文本用于预览，把完整结构验证放在确认动作之前。

## 06 组装业务工作流

从 [06-workflow.ts](../src/examples/06-workflow.ts) 进入 [workflow.ts](../src/chains/workflow.ts)。先看 createWorkflow 的返回值，再分别追 dispatch 与 english。

- 入口的 normalize 拒绝非法工单。先验证再分流可以少发无效模型请求。
- dispatch 只依赖规则。english 只把 text 和输出要求拼给模型。工单编号与处理建议保留在应用侧。本例没有对正文中的隐私信息做自动脱敏。
- 两个分支都成功才交付完整结果。如果模型失败，当前工作流抛出异常。业务上若允许只显示分流结果，可以给翻译分支设计明确的失败状态。
- [工作流测试](../tests/workflow.test.ts) 用自定义 fetch 回放 Chat Completions 响应，检查请求内容、返回结构、失败边界和三条工单的对应关系。

`pnpm run live` 把回放模型换成 ChatOpenAI。详情见 [README](../README.md)。只有这一条翻译任务需要云端能力，路由依然由本地规则执行。

## 07 会话历史

运行 `pnpm run history`，读 [history.ts](../src/chains/history.ts) 和 [history.test.ts](../tests/history.test.ts)。注意两个不同的参数位置。

```ts
const chain = createHistoryChain();
await chain.invoke(
  { question: "预约 P-1024 无法入场。" },
  { configurable: { sessionId: "A" } },
);
```

业务参数中的 question 是当前用户问题。第二个参数中的 sessionId 用于选择历史存储。`MessagesPlaceholder("history")` 只负责展开消息。包装器在执行前读取历史，成功后通过 onEnd 把本轮 human 和 ai 写回。这里用 `new Map()` 管理独立的内存历史，字符串输出无需额外指定 outputMessagesKey。

同一会话的第一轮消息顺序为 system、human，第二轮为 system、human、ai、human。B 首次追问时看不到 A 的编号。B 提供 P-2048 后，A 仍回忆 P-1024。重复创建链会创建新的 Map。此实现没有跨进程持久化、容量限制、同一会话并发写入控制或用户身份验证。

[RunnableWithMessageHistory 官方说明](https://reference.langchain.com/javascript/langchain-core/runnables/RunnableWithMessageHistory)已标注弃用。本实验用于理解现有源码。新项目可评估 LangGraph 的持久化，服务端应从已授权的用户和会话确定存储范围。

## SDK 源码与两个可复现实验

以本项目锁定的 @langchain/core 1.5.2 为准。进入 `node_modules/@langchain/core/dist/runnables/`，对照下面的位置阅读编译后的 JavaScript。升级后以方法名重新查找。

| 文件       | 位置                                      | 追踪问题                              |
| ---------- | ----------------------------------------- | ------------------------------------- |
| base.js    | 87、757、949、970、998                    | 默认 batch、Each、Sequence 如何调度   |
| base.js    | 1116、1311、1571、1623、1702              | Map、Lambda、自动转换、Assign 与 Pick |
| branch.js  | 87–97                                     | 条件命中后如何决定要不要执行默认分支  |
| router.js  | 48–62                                     | 分批切片后如何选择目标处理器          |
| history.js | _enterHistory、_exitHistory、_mergeConfig | 历史读写和会话选择                    |

单独执行 `pnpm run probe`。下面是 [probe.ts](../src/probe.ts) 在本次安装版本上的观察，升级后可重新验证。

1. **命中条件但返回 false**。条件命中时返回 false，默认分支返回 true，实际拿到 true。该版本的 invoke 路径使用 `if (!result)` 判断是否补跑默认分支。工单链使用非空队列名。如果业务需要 false，可以先返回 `{ value: false }` 再取值。
2. **混合路由跨批次**。使用 gate、billing、billing 三个 key，maxConcurrency 设为 2。逐项调用的第三个结果是 billing/3，直接 router.batch 得到 gate/3。当前代码的第二批从局部下标 0 开始选择处理器。业务链在 Lambda 中对每项调用 router.invoke，并通过混合队列测试保护这个行为。

## 真实模型实验记录

2026-12-13，使用百炼北京的 OpenAI 兼容接口与 `qwen-plus`，通过 [08-live.ts](../src/examples/08-live.ts) 的两个入口运行。三次调用均返回 HTTP 200，结束原因为 `stop`。下表是这次运行的观测值，后续输出和用量可能变化。

| 入口       | 观测结果                                              | total_tokens |
| ---------- | ----------------------------------------------------- | -----------: |
| 工单翻译   | 译文通过结构校验，关键词为 reservation、charge、entry |          419 |
| 对话第一轮 | 输入预约 P-1024 无法入场，模型给出排查建议            |          221 |
| 对话第二轮 | 只问「我的预约编号是什么？」，模型正确返回 P-1024     |          248 |

这次共用 888 tokens。分流到 gate 由本地逻辑决定。第一轮回答提到了核查系统记录，但程序没有连接订单或闸机系统。模型能从会话中取回编号，不能据此确认预约状态或实际执行了操作。

## 验证范围与复习

- 自动化测试仍使用本地回放，不依赖上面的云端实验，也不会自动请求付费模型。
- 复习时先回答三个问题。为什么在同一次 assign 中不能依赖刚派生的 queue？为什么把 Lambda 放在流末尾会影响首块输出？如果一个会话每次请求都重新创建链，第二轮能看到什么？
- 需要继续扩展时，可以让上游先把一段多行工单解析成 Ticket[]，再用 RunnableEach 把整批交给 createWorkflow。测试空数组、单项失败和顺序，避免重复调用收费模型。
