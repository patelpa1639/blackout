import type { PerspectiveCamera } from "three";
import type { View } from "./renderer";
import type { Point } from "./atlas";

// The same camera transform drives the harbor, hit targets and test projections.
export function pose(
  camera: PerspectiveCamera,
  view: View,
  width: number,
  height: number,
  aim?: Point,
) {
  camera.aspect = width / height;
  const distance = Math.max(116, Math.min(246, view.width * 1.47));
  // Close views look back across the harbor. Keep the distant shoreline
  // behind the virtual camera out of the foreground as the ship leaves.
  camera.near = aim ? Math.max(0.5, distance - 55) : 0.5;
  camera.fov =
    (2 * Math.atan(view.width / (2 * camera.aspect * distance)) * 180) /
    Math.PI;
  const radial = distance * Math.cos(view.tilt);
  const [x, y, z] = aim ?? [0, 4.9, 0];
  camera.position.set(
    x + radial * Math.sin(view.yaw),
    y + distance * Math.sin(view.tilt),
    z + radial * Math.cos(view.yaw),
  );
  camera.lookAt(x, y, z);
  camera.setViewOffset(
    width,
    height,
    width * (0.5 - view.cx),
    height * (0.5 - view.cy),
    width,
    height,
  );
  camera.updateMatrixWorld();
  return distance;
}
