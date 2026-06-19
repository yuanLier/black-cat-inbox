import { describe, it, expect } from "vitest";
import { bubbleMessage } from "./petPresenter";

describe("petPresenter", () => {
  it("returns received message", () => {
    expect(bubbleMessage("received")).toBe("收到了");
  });

  it("returns found with count", () => {
    expect(bubbleMessage("found", 3)).toBe("找到了 3 张纸条");
  });

  it("returns miss message", () => {
    expect(bubbleMessage("miss")).toBe("没找到特别像的纸条");
  });

  it("returns empty input message", () => {
    expect(bubbleMessage("empty")).toBe("输入不能为空哦。");
  });

  it("returns error message", () => {
    expect(bubbleMessage("error")).toBe("保存失败了，再试一次吧。");
  });
});
