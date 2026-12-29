import { buildMesh, type Outlines } from "./globe-mesh";
import outlines from "./globe-outlines.json";

const mesh = buildMesh(outlines as Outlines);
(self as unknown as Worker).postMessage(mesh, [
  mesh.land.points.buffer,
  mesh.land.index.buffer,
  mesh.lakes.points.buffer,
  mesh.lakes.index.buffer,
  mesh.coast.buffer,
  mesh.shore.buffer,
  mesh.borders.buffer,
  mesh.states.buffer,
]);
