// Do all collision and aspect calculations in canvas pixels, even on mixed-unit walls.
const clamp = (n, max) => Math.max(0, Math.min(n, max));
const right = r => r.x + r.width;
const bottom = r => r.y + r.height;

export function aspectRatio(tile, sourceRatio) {
  switch (tile.aspect) {
    case "fourByThree": return 4 / 3;
    case "sixteenByNine": return 16 / 9;
    case "respectSource":
    case "contain": return sourceRatio || 0;
    default: return 0; // Explicit fill and crop modes follow the available space.
  }
}

export function fit(box, ratio, centered = false) {
  if (!ratio) return { ...box };
  const width = Math.min(box.width, box.height * ratio);
  const height = width / ratio;
  return {
    x: box.x + (centered ? (box.width - width) / 2 : 0),
    y: box.y + (centered ? (box.height - height) / 2 : 0),
    width, height
  };
}

// A smaller grid displays a subset, just like the fixed presets. Retain valid
// placements first, then fill holes left by deletes or clamped coordinates.
export function gridTiles(tiles, columns, rows) {
  const cells = columns * rows;
  const shown = tiles.slice(0, cells);
  const used = new Set();
  const missing = [];
  const single = (tile, i) => ({ ...tile, column: i % columns, row: Math.floor(i / columns),
    columnSpan: 1, rowSpan: 1 });

  shown.forEach((tile, index) => {
    const { column, row, columnSpan, rowSpan } = tile;
    if (column + columnSpan > columns || row + rowSpan > rows) {
      missing.push(index);
      return;
    }
    const occupied = [];
    for (let y = row; y < row + rowSpan; y++) {
      for (let x = column; x < column + columnSpan; x++) {
        const cell = y * columns + x;
        if (used.has(cell)) {
          missing.push(index);
          return;
        }
        occupied.push(cell);
      }
    }
    occupied.forEach(cell => used.add(cell));
  });

  // Spans may consume all the space in the resized grid.
  if (cells - used.size < missing.length) return shown.map(single);
  let cell = 0;
  for (const index of missing) {
    while (used.has(cell)) cell++;
    shown[index] = single(shown[index], cell++);
  }
  return shown;
}

export function gridBox(bounds, columns, rows, column, row, columnSpan = 1, rowSpan = 1, gap = 0) {
  const dx = (bounds.width + gap) / columns;
  const dy = (bounds.height + gap) / rows;
  return { x: bounds.x + column * dx, y: bounds.y + row * dy,
    width: columnSpan * dx - gap, height: rowSpan * dy - gap };
}

export function toGeometry(rect, sizeUnit, bounds) {
  const dx = sizeUnit === "pixels" ? 1 : 100 / bounds.width;
  const dy = sizeUnit === "pixels" ? 1 : 100 / bounds.height;
  return { sizeUnit, x: rect.x * dx, y: rect.y * dy, width: rect.width * dx, height: rect.height * dy };
}

export function fromGeometry(tile, bounds) {
  const dx = tile.sizeUnit === "pixels" ? 1 : bounds.width / 100;
  const dy = tile.sizeUnit === "pixels" ? 1 : bounds.height / 100;
  return { x: tile.x * dx, y: tile.y * dy, width: tile.width * dx, height: tile.height * dy };
}

// A shared edge can drift by a fraction of a pixel when round-tripping percentages.
const epsilon = 1e-7;
export function overlaps(a, b) {
  return a.x < right(b) - epsilon && right(a) > b.x + epsilon &&
    a.y < bottom(b) - epsilon && bottom(a) > b.y + epsilon;
}

// The closest legal position touches a wall/neighbor edge or retains the requested coordinate.
// Sweep occupied Y intervals along each possible X instead of quantizing onto a grid.
export function nearest(rect, bounds, occupied) {
  const maxX = bounds.width - rect.width;
  const maxY = bounds.height - rect.height;
  if (maxX < -epsilon || maxY < -epsilon) return null;
  const x = clamp(rect.x, maxX);
  const y = clamp(rect.y, maxY);
  const target = { ...rect, x, y };
  if (!occupied.some(r => overlaps(target, r))) return target;

  const xs = new Set([x, 0, maxX]);
  for (const r of occupied) {
    xs.add(right(r));
    xs.add(r.x - rect.width);
  }
  const sorted = [...occupied].sort((a, b) => a.y - b.y);
  let best = null;
  let distance = Infinity;
  for (const left of xs) {
    if (left < 0 || left > maxX || (left - x) ** 2 >= distance) continue;
    let top = 0;
    const consider = end => {
      if (end - top + epsilon < rect.height) return;
      const candidate = Math.max(top, Math.min(y, end - rect.height));
      const d = (left - x) ** 2 + (candidate - y) ** 2;
      if (d < distance) {
        best = { ...rect, x: left, y: candidate };
        distance = d;
      }
    };
    for (const r of sorted) {
      if (left >= right(r) - epsilon || left + rect.width <= r.x + epsilon) continue;
      consider(r.y);
      top = Math.max(top, bottom(r));
    }
    consider(bounds.height);
  }
  return best;
}

// A growing rectangle may slide along an obstacle, but its top-left corner stays fixed.
export function resize(start, width, height, ratio, bounds, occupied) {
  const w = Math.min(Math.max(Math.min(48, start.width), width), bounds.width - start.x);
  const h = Math.min(Math.max(Math.min(36, start.height), height), bounds.height - start.y);
  let result = fit({ ...start, width: w, height: h }, ratio);
  for (const r of occupied) {
    if (!overlaps(result, r)) continue;
    const dx = r.x - start.x;
    const dy = r.y - start.y;
    if (dx / result.width > dy / result.height) result.width = dx;
    else result.height = dy;
    result = fit(result, ratio);
  }
  return result;
}

export function split(area, count) {
  if (!count) return [];
  const columns = Math.min(count, Math.max(1, Math.round(Math.sqrt(count * area.width / area.height * 9 / 16))));
  const rows = Math.ceil(count / columns);
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    return gridBox(area, Math.min(columns, count - row * columns), rows, index % columns, row);
  });
}

// Reconcile old overlapping layouts, newly added cameras and viewport changes.
// Never write a smaller display's adjustments back just because a viewer opened it.
export function arrange(items, bounds) {
  const placed = [];
  for (const { tile, ratio } of items) {
    const requested = fromGeometry(tile, bounds);
    const box = fit({ ...requested, width: Math.min(bounds.width, requested.width),
      height: Math.min(bounds.height, requested.height) }, ratio);
    let candidate = nearest(box, bounds, placed);
    for (let scale = 0.9; !candidate && scale >= 0.2; scale -= 0.1) {
      if (box.width * scale < 48 || box.height * scale < 36) break;
      candidate = nearest({ ...box, width: box.width * scale, height: box.height * scale }, bounds, placed);
    }
    if (!candidate)
      return split(bounds, items.length).map((cell, i) => fit(cell, items[i].ratio, true));
    placed.push(candidate);
  }
  return placed;
}

export const snapLayouts = [[2, 1], [1, 2], [3, 1], [2, 2], [3, 3], [4, 4]];

// Put the dragged camera in the chosen zone. Divide the other zones among the remaining cameras.
export function snap(items, bounds, index, columns, rows, zone) {
  const zones = Array.from({ length: columns * rows }, (_, i) =>
    gridBox(bounds, columns, rows, i % columns, Math.floor(i / columns)));
  const [selected] = zones.splice(zone, 1);
  const rest = items.length - 1;
  const available = zones.flatMap((area, i) =>
    split(area, Math.floor(rest / zones.length) + Number(i < rest % zones.length)));
  available.splice(index, 0, selected);
  return available.map((cell, i) => fit(cell, items[i].ratio, true));
}
