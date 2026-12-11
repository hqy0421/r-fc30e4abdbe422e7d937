import { round } from "../core/numbers.js";
import { relativeIntersection } from "./geometry.js";

const coverTolerance = .5;
const contactTolerance = 1;

export function coveredRange(drawing, side) {
  if (!drawing || !side) return null;
  const overlap = relativeIntersection(drawing, side);
  const width = round(overlap.width, 2);
  const height = round(overlap.height, 2);
  if (width < coverTolerance || height < coverTolerance) return null;
  const total = side.width * side.height;
  return {
    x: round(overlap.x, 2),
    y: round(overlap.y, 2),
    width,
    height,
    percentage: total ? round(100 * width * height / total) : null
  };
}

export function edgeContact(drawing, side) {
  if (!drawing || !side || coveredRange(drawing, side)) return false;
  const overlapsX = drawing.x < side.x + side.width && side.x < drawing.x + drawing.width;
  const overlapsY = drawing.y < side.y + side.height && side.y < drawing.y + drawing.height;
  const touchesX = Math.abs(side.x - (drawing.x + drawing.width)) <= contactTolerance ||
    Math.abs(drawing.x - (side.x + side.width)) <= contactTolerance;
  const touchesY = Math.abs(side.y - (drawing.y + drawing.height)) <= contactTolerance ||
    Math.abs(drawing.y - (side.y + side.height)) <= contactTolerance;
  return (touchesX && overlapsY) || (touchesY && overlapsX);
}

export function sideCoverage(geometry) {
  return coveredRange(
    geometry?.regions.get("drawing")?.visual,
    geometry?.regions.get("side")?.visual
  );
}

export function coverageMarker(geometry) {
  const frame = geometry?.regions.get("frame");
  const covered = sideCoverage(geometry);
  if (!frame || !covered) return null;
  const scale = frame.offset.width ? frame.visual.width / frame.offset.width : 1;
  return {
    x: round((covered.x - frame.visual.x) / scale, 1),
    y: round((covered.y - frame.visual.y) / scale, 1),
    width: round(covered.width / scale, 1),
    height: round(covered.height / scale, 1),
    percentage: covered.percentage
  };
}

export function rulerReading(geometry) {
  if (!geometry) return null;
  const frame = geometry.regions.get("frame");
  const marks = 5;
  return {
    width: frame.visual.width,
    divisions: Array.from({ length: marks + 1 }, (_, index) => frame.visual.width * index / marks)
  };
}

export function cropReading(box) {
  if (!box?.visible) return { horizontal: 0, vertical: 0 };
  return {
    horizontal: Math.max(box.scroll.width - box.content.width, 0),
    vertical: Math.max(box.scroll.height - box.content.height, 0)
  };
}

export function inspectGeometry(geometry) {
  if (!geometry) return [];
  const { regions, host } = geometry;
  const issues = [];
  const frame = regions.get("frame");
  const annotation = regions.get("annotations");
  const drawing = regions.get("drawing");
  const side = regions.get("side");
  if (frame.visual.width > host.width) {
    issues.push({ kind: "warn", title: "外框超出检视区", region: "frame",
      detail: "水平滚动可继续查看外框。" });
  }

  const overlap = relativeIntersection(frame.visual, drawing.visual);
  if (overlap.width + coverTolerance < drawing.visual.width ||
      overlap.height + coverTolerance < drawing.visual.height) {
    issues.push({ kind: "alert", title: "内图框跨出外框", region: "drawing",
      detail: "检查轮廓是否全部留在工作区域内。" });
  }

  const covered = coveredRange(drawing.visual, side?.visual);
  if (covered) {
    issues.push({
      kind: "alert",
      title: "内图框遮住侧图，回查后再继续",
      region: "side",
      detail: `实际遮住 ${round(covered.width)} × ${round(covered.height)} px，占侧图 ${covered.percentage}%。` +
        "请核对被遮住的边线和注记，确认侧图仍可辨认后再继续。"
    });
  } else if (edgeContact(drawing.visual, side?.visual)) {
    issues.push({
      kind: "ok",
      title: "内图框与侧图相贴无覆盖",
      region: "side",
      detail: "内图框只是贴住侧图边缘，没有遮住侧图内容，可以继续校核。"
    });
  }

  const crop = cropReading(annotation);
  if (crop.vertical > 0 || crop.horizontal > 0) {
    issues.push({ kind: "warn", title: "标注带存在溢出", region: "annotations",
      detail: "缩放检视或调节标注带试算空间。" });
  }

  if (!issues.length) {
    issues.push({
      kind: "ok",
      title: "外框内无跨界",
      region: "frame",
      detail: "按当前外框与内图框的实际区域判定。"
    });
  }
  return issues;
}
