export type BubbleKind = "received" | "found" | "miss" | "empty" | "error";

export function bubbleMessage(kind: BubbleKind, count?: number) {
  if (kind === "received") return "收到了";
  if (kind === "found") return `找到了 ${count ?? 0} 张纸条`;
  if (kind === "miss") return "没找到特别像的纸条";
  if (kind === "empty") return "输入不能为空哦。";
  return "保存失败了，再试一次吧。";
}
