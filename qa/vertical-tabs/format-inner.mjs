import { readFileSync } from "node:fs";
const data = JSON.parse(readFileSync("qa/vertical-tabs/evidence/studio-inner.json", "utf8").replace(/^\uFEFF/, ""));
for (const item of data.filter((x) => x.depth <= 3)) {
  console.log(
    `${"  ".repeat(item.depth)}${item.tag}.${item.cls.slice(0, 46)} y=${item.y} h=${item.h} w=${item.w} cols=${item.gridCols || ""} minH=${item.minH || ""} align=${item.alignItems || ""}`
  );
}
