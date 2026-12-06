/**
 * Reconstruct a closed shallow volume from a traced silhouette. The visible
 * face is projected from the historical plate. The far side reuses the same
 * painted pixels to avoid an artificial dark rim at a shallow angle.
 */
export function buildRelief(THREE, { outline, thickness, ground, softEdge }, bounds, plateWidth, rimDepth = () => 0) {
  const [left, top, width, height] = bounds;
  const points = outline.map(([x, y]) => new THREE.Vector2(x, y));
  let faces = THREE.ShapeUtils.triangulateShape(points, []);
  function edge(a, b) { return a < b ? a + ':' + b : b + ':' + a; }
  const counts = new Map();
  for (const face of faces) {
    for (let i = 0; i < 3; i++) {
      const key = edge(face[i], face[(i+1)%3]);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  // Triangulation may skip a collinear contour sample. Join both sides along
  // the boundary of the actual triangles, including any resulting longer edges.
  let rimEdges = new Set([...counts].filter(([,count]) => count === 1).map(([key]) => key));
  const rim = new Set([...rimEdges].flatMap(key => key.split(':').map(Number)));
  const midpoints = new Map();
  function split(a, b, nextRim) {
    const key = edge(a, b);
    if (midpoints.has(key)) return midpoints.get(key);
    const index = points.length;
    points.push(points[a].clone().lerp(points[b], .5));
    midpoints.set(key, index);
    if (rimEdges.has(key)) {
      rim.add(index);
      nextRim.add(edge(a, index));
      nextRim.add(edge(index, b));
    }
    return index;
  }
  for (let step = 0; step < 3; step++) {
    const nextRim = new Set();
    faces = faces.flatMap(([a, b, c]) => {
      const ab = split(a, b, nextRim), bc = split(b, c, nextRim), ca = split(c, a, nextRim);
      return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]];
    });
    rimEdges = nextRim;
  }
  function separateFaces(face) {
    for (let i = 0; i < 3; i++) {
      const a = face[i], b = face[(i+1)%3], c = face[(i+2)%3];
      if (rim.has(a) && rim.has(b) && !rimEdges.has(edge(a, b))) {
        // A chord can join two rim vertices without being part of the silhouette.
        // Give its centre thickness so only the true rim is shared by both faces.
        const middle = split(a, b);
        return separateFaces([a,middle,c]).concat(separateFaces([middle,b,c]));
      }
    }
    return [face];
  }
  faces = faces.flatMap(separateFaces);

  function distanceToContour({ x, y }) {
    return Math.sqrt(outline.reduce((best, [ax, ay], index) => {
      const [bx, by] = outline[(index + 1) % outline.length];
      const dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax)*dx + (y - ay)*dy) / (dx*dx + dy*dy || 1)));
      return Math.min(best, (x - ax - t*dx)**2 + (y - ay - t*dy)**2);
    }, Infinity));
  }
  const positions = [], uv = [], sides = [[], []];
  function vertex({ x, y }, depth) {
    positions.push((x - left - width/2) / plateWidth, (top + height/2 - y) / plateWidth, depth);
    uv.push((x - left) / width, 1 - (y - top) / height);
    return positions.length/3 - 1;
  }
  for (const [index, point] of points.entries()) {
    const distance = rim.has(index) ? 0 : distanceToContour(point) / plateWidth;
    const dome = 1 - Math.exp(-distance * 44);
    const abovePerch = Math.max(0, Math.min(1, (ground - point.y) / (plateWidth*.09)));
    // Contact at the lower portion joins the original feet and support.
    const lift = softEdge ? rimDepth(point.x, point.y) + .002 : thickness*.22 * abovePerch * abovePerch;
    const profile = softEdge ? dome : Math.sqrt(dome);
    const near = vertex(point, lift + profile * thickness);
    sides[0].push(near);
    sides[1].push(rim.has(index) ? near : vertex(point, lift - profile * thickness * .57));
  }

  const front = faces.flatMap(([a,b,c]) => [sides[0][a], sides[0][c], sides[0][b]]);
  const back = faces.flatMap(([a,b,c]) => [sides[1][a], sides[1][b], sides[1][c]]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(front.concat(back));
  geometry.computeVertexNormals();
  return geometry;
}

export function scenicDepth(terrain, x, y) {
  return terrain.reduce((depth, [cx, cy, rx, ry, height]) =>
    depth + height * Math.exp(-2.5 * (((x-cx)/rx)**2 + ((y-cy)/ry)**2)), 0);
}
