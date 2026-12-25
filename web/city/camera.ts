import type { PerspectiveCamera } from "three";
import type { View } from "./renderer";

// The same camera transform drives the harbor, hit targets and test projections.
export function pose(
  camera: PerspectiveCamera,
  view: View,
  width: number,
  height: number,
) {
  camera.aspect = width / height;
  const distance = Math.max(116, Math.min(246, view.width * 1.47));
  camera.fov =
    (2 * Math.atan(view.width / (2 * camera.aspect * distance)) * 180) /
    Math.PI;
  const radial = distance * Math.cos(view.tilt);
  const heightAtCenter = 4.9;
  camera.position.set(
    radial * Math.sin(view.yaw),
    heightAtCenter + distance * Math.sin(view.tilt),
    radial * Math.cos(view.yaw),
  );
  camera.lookAt(0, heightAtCenter, 0);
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
