# AI-10 · Runnable Chains

同一张工单同时提到「已扣款」和「无法入场」，应该先派给哪个队列？本实验用 TypeScript 和 LangChain Expression Language（LCEL）组装一条客服工作流。它给出处理建议、英文翻译和三个关键词，可单独更换模型或检查任一步的输出。

[中文源码学习指南](docs/LEARNING_GUIDE.md) · [完整工作流](src/chains/workflow.ts) · [工单样本](src/tickets.ts) · [Engineering Lab](https://github.com/Maimai10808/engineering-lab)

## 从这里开始

使用 Node.js 22 或以上和 pnpm 12.26.0。在项目根目录执行以下命令。首次安装需要访问 npm。

```sh
pnpm install --frozen-lockfile
pnpm run compare
pnpm run workflow
```

`pnpm run demo` 顺序运行 01–07。默认无需模型密钥、Docker 或数据库。离线译文从三条虚构样本中按原文匹配，未知文本会明确报错。分流规则支持自定义工单。所有示例只打印建议，不连接停车系统或发起退款。

```text
[P-1024] gate · 先核验入场权限，再核对扣款记录。
I was charged for the reservation but cannot enter the garage.
reservation / charge / entry
```

| 命令                | 实验                              | 看什么                                      |
| ------------------- | --------------------------------- | ------------------------------------------- |
| `pnpm run compare`  | [01](src/examples/01-compare.ts)  | 手写三次 await、Sequence 和 pipe 的输入输出 |
| `pnpm run map`      | [02](src/examples/02-map.ts)      | 并发分支、当前输入、对象简写和 assign       |
| `pnpm run route`    | [03](src/examples/03-routing.ts)  | 规则优先级、按 key 派单和 Pick              |
| `pnpm run batch`    | [04](src/examples/04-batch.ts)    | 一批输入、数组节点与单项失败                |
| `pnpm run stream`   | [05](src/examples/05-stream.ts)   | 同一回复为何从三块变成一块                  |
| `pnpm run workflow` | [06](src/examples/06-workflow.ts) | 把分流与翻译组装成双语处理建议              |
| `pnpm run history`  | [07](src/examples/07-history.ts)  | 两个会话各自记住哪个预约编号                |
| `pnpm run probe`    | [版本实验](src/probe.ts)          | 复现 core 1.5.2 的 falsy 分支和分批路由行为 |

试着换一条自己写的工单。下面三次运行只执行本地规则。

```sh
pnpm run route -- "支付成功，但闸机未开"
pnpm run route -- "退款什么时候到账"
pnpm run route -- "想把预约改到下周"
```

## 可选的真实模型

[08-live.ts](src/examples/08-live.ts) 是唯一主动读取 .env 和请求在线模型的入口。先执行 `cp -n .env.example .env`，按[配置模板](.env.example)在本机填入 `OPENAI_API_KEY`。默认地址为 DashScope 的 OpenAI 兼容接口，默认模型为 `qwen-plus`。如更换服务商，请一起核对 URL、模型名和密钥。

- `pnpm run live` 给一张虚构工单添加英文译文，正常执行一次模型请求。
- `pnpm run live:history` 在同一进程顺序对话两轮，正常执行两次模型请求。第二轮包含上一轮的用户消息和回复。

两个命令分别执行，可能产生费用。未配置密钥时提前退出。模型输出需要通过格式校验，实际内容可能不同。历史仅存于当前实例，退出后消失。课程中的 RunnableWithMessageHistory 已被标记弃用，详见[会话实验](docs/LEARNING_GUIDE.md#07-会话历史)。

## 格式和验证

```sh
pnpm run format
pnpm run format:check
pnpm run check
pnpm test
pnpm run build
node dist/src/demo.js
```

使用独立的 [Prettier 配置](.prettierrc.json)，排除锁文件、依赖及构建产物。自动化测试通过本地消息和 HTTP 响应回放检查数据流，不需要真实凭据。开发验证环境为 Node.js 24.5.0。
