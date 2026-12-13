import { z } from "zod";

// 虚构工单。text 用来翻译，编号留在应用内做结果关联。
export const ticketSchema = z.strictObject({
  id: z
    .string()
    .trim()
    .regex(/^P-\d+$/),
  text: z.string().trim().min(1).max(500),
});

export type Ticket = z.infer<typeof ticketSchema>;

export const gateTicket = {
  id: "P-1024",
  text: "预约已扣款，但无法入场。",
};

export const tickets = [
  gateTicket,
  { id: "P-2048", text: "取消预约后还没收到退款。" },
  { id: "P-4096", text: "如何修改预约时间？" },
] satisfies Ticket[];
