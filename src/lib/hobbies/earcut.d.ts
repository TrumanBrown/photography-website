/** three.js ships mapbox's earcut without types. */
declare module "three/src/extras/lib/earcut.js" {
  export default function earcut(
    data: number[],
    holes?: number[] | null,
    dim?: number,
  ): number[];
}
