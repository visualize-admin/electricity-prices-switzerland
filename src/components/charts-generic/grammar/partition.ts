import { hierarchy, treemap, treemapSquarify } from "d3";

import type { HierarchyRectangularNode } from "d3";

export type PartitionCell<D> = {
  datum: D;
  x: number;
  y: number;
  width: number;
  height: number;
};

/**
 * Splits a rectangle into one cell per leaf, each with an area proportional to
 * its value, tiling the rectangle exactly. The squarified layout is computed in
 * the rectangle it is given, so callers lay it out once in a reference
 * rectangle (e.g. the shape without zooming) and stretch the result into the
 * drawn shape: resizing then moves the cells instead of rearranging them.
 */
export const partitionRect = <D>({
  width,
  height,
  root,
  children,
  value,
}: {
  width: number;
  height: number;
  /** Container node; its children are the top-level groups of the layout. */
  root: D;
  children: (node: D) => D[] | undefined;
  /** Weight of a leaf. Only leaves count: a group's area is its children's. */
  value: (node: D) => number;
}): PartitionCell<D>[] => {
  if (!(width > 0) || !(height > 0)) return [];
  // Groups must not weigh anything themselves: d3 divides by the summed value
  // of the parent, so a group that also carried its own count would scale its
  // children down and the cells would no longer fill the rectangle.
  const ownWeight = (node: D) => (children(node)?.length ? 0 : value(node));
  const tree = hierarchy(root, children).sum(ownWeight);
  // Cells follow the order the children are given, so callers decide the order
  // inside the rectangle (e.g. by price).
  const layout = treemap<D>()
    .tile(treemapSquarify)
    .size([width, height])
    .paddingOuter(0);
  const laidOut = layout(tree) as HierarchyRectangularNode<D>;
  return laidOut.leaves().map((leaf) => ({
    datum: leaf.data,
    x: leaf.x0,
    y: leaf.y0,
    width: leaf.x1 - leaf.x0,
    height: leaf.y1 - leaf.y0,
  }));
};
