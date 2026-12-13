// 顺序执行七个离线实验。显式的 live 命令有独立入口。
console.log("\n01 · 三种写法，一份结构化译文");
await import("./examples/01-compare.js");
console.log("\n02 · 并行分析同一张工单");
await import("./examples/02-map.js");
console.log("\n03 · 优先级与路由");
await import("./examples/03-routing.js");
console.log("\n04 · 多张工单与单项失败");
await import("./examples/04-batch.js");
console.log("\n05 · 观察流式输出在哪里被合并");
await import("./examples/05-stream.js");
console.log("\n06 · 给客服的双语处理建议");
await import("./examples/06-workflow.js");
console.log("\n07 · 按会话回查预约编号");
await import("./examples/07-history.js");
