import * as React from "react";
import type { SVGProps } from "react";
export interface SpeakerLowIconProps extends SVGProps<SVGSVGElement> {
  size?: number | string;
}
/**
 * speaker-low
 * Phosphor
 * @url https://icon-sets.iconify.design/ph
 * @license MIT
 */
export const SpeakerLowIcon = (props: SpeakerLowIconProps) => {
  return (
    <svg
      viewBox="0 0 256 256"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      width={props.size || "1em"}
      height={props.size || "1em"}
      {...props}
    >
      <path
        fill="currentColor"
        d="M155.51 24.81a8 8 0 0 0-8.42.88L77.25 80H32a16 16 0 0 0-16 16v64a16 16 0 0 0 16 16h45.25l69.84 54.31A8 8 0 0 0 160 224V32a8 8 0 0 0-4.49-7.19M32 96h40v64H32Zm112 111.64l-56-43.55V91.91l56-43.55ZM208 128a39.93 39.93 0 0 1-10 26.46a8 8 0 0 1-12-10.58a24 24 0 0 0 0-31.72a8 8 0 1 1 12-10.58A40 40 0 0 1 208 128"
      />
    </svg>
  );
};
