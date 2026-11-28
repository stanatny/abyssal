const CANONICAL_CUBE_TETRA = "0,1,3,7/0,1,5,7/0,2,3,7/0,2,6,7/0,4,5,7/0,4,6,7";
const CANONICAL_TETRA_FACES = "1,2,3/0,3,2/0,1,3/0,2,1";
const MAX_TEMPLATES = 24;
const MAX_TEMPLATE_CELLS = 512;
const templates = new Map();

/** 只缓存不可变连通性；四面体朝向和真实顶点每次仍由原运算确定。 */
export function getTitanLavaSheetTopology(
  rows,
  columns,
  cubeTetra,
  tetraFaces,
) {
  // 公开cell仍沿用原共享四面体列表；如果外部修改它，就退回完整原算法。
  if (
    !Number.isInteger(rows) ||
    !Number.isInteger(columns) ||
    rows < 2 ||
    columns < 2 ||
    (rows - 1) * (columns - 1) > MAX_TEMPLATE_CELLS ||
    cubeTetra.map((tetra) => tetra.join(",")).join("/") !==
      CANONICAL_CUBE_TETRA ||
    tetraFaces.map((face) => face.join(",")).join("/") !== CANONICAL_TETRA_FACES
  )
    return null;
  const key = `${rows}/${columns}`;
  if (templates.has(key)) return templates.get(key);
  const idx = (row, column, layer = 0) =>
      layer * rows * columns + row * columns + column,
    cells = [],
    survivingFaces = new Map();
  for (let row = 0; row < rows - 1; row++)
    for (let column = 0; column < columns - 1; column++) {
      const ids = [
          idx(row, column),
          idx(row, column + 1),
          idx(row + 1, column),
          idx(row + 1, column + 1),
          idx(row, column, 1),
          idx(row, column + 1, 1),
          idx(row + 1, column, 1),
          idx(row + 1, column + 1, 1),
        ],
        tetrahedra = cubeTetra.map((local) => ({
          ids: local.map((index) => ids[index]),
          boundaryMask: 0,
        }));
      cells.push({ row, column, ids, tetrahedra });
      for (const tetra of tetrahedra)
        for (let opposite = 0; opposite < 4; opposite++) {
          const faceKey = tetraFaces[opposite]
            .map((index) => tetra.ids[index])
            .sort((a, b) => a - b)
            .join("/");
          if (survivingFaces.has(faceKey)) survivingFaces.delete(faceKey);
          else survivingFaces.set(faceKey, { tetra, opposite });
        }
    }
  for (const { tetra, opposite } of survivingFaces.values())
    tetra.boundaryMask |= 1 << opposite;
  for (const cell of cells) {
    Object.freeze(cell.ids);
    for (const tetra of cell.tetrahedra) {
      Object.freeze(tetra.ids);
      Object.freeze(tetra);
    }
    Object.freeze(cell.tetrahedra);
    Object.freeze(cell);
  }
  const template = Object.freeze(cells);
  if (templates.size >= MAX_TEMPLATES)
    templates.delete(templates.keys().next().value);
  templates.set(key, template);
  return template;
}
