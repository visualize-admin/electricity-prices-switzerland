import { describe, expect, it } from "vitest";

import { partitionRect } from "./partition";

type Node = { key: string; count: number; children?: Node[] };

const layout = (children: Node[], width = 100, height = 100) => {
  const root: Node = { key: "root", count: 0, children };
  return partitionRect({
    width,
    height,
    root,
    children: (node) => node.children,
    value: (node) => node.count,
  });
};

const area = (cell: { width: number; height: number }) =>
  cell.width * cell.height;

const areaOf = (cells: { datum: Node; width: number; height: number }[], key: string) =>
  cells
    .filter((cell) => cell.datum.key === key)
    .reduce((sum, cell) => sum + area(cell), 0);

describe("partitionRect", () => {
  it("tiles the rectangle, with areas proportional to the counts", () => {
    const cells = layout([
      { key: "a", count: 50 },
      { key: "b", count: 30 },
      { key: "c", count: 20 },
    ]);
    expect(cells.map((cell) => area(cell)).sort((a, b) => b - a)).toEqual([
      5000, 3000, 2000,
    ]);
  });

  it("fills the rectangle with a single leaf", () => {
    const [cell] = layout([{ key: "a", count: 7 }], 25, 2);
    expect(cell.width).toBe(25);
    expect(cell.height).toBe(2);
  });

  it("lays the children out in the order it is given", () => {
    const cells = layout([
      { key: "c", count: 10 },
      { key: "a", count: 10 },
      { key: "b", count: 10 },
    ]);
    const first = [...cells].sort((p, q) => p.y - q.y || p.x - q.x)[0];
    expect(first.datum.key).toBe("c");
  });

  it("sizes a group by its leaves, not by its own count", () => {
    const cells = layout([
      {
        key: "group-a",
        count: 60,
        children: [
          { key: "a1", count: 30 },
          { key: "a2", count: 30 },
        ],
      },
      {
        key: "group-b",
        count: 40,
        children: [{ key: "b1", count: 40 }],
      },
    ]);
    expect(areaOf(cells, "a1") + areaOf(cells, "a2")).toBe(6000);
    expect(areaOf(cells, "b1")).toBe(4000);
  });
});
