import * as React from "react";
import type { SVGProps } from "react";
export interface DotsSixVerticalIconProps extends SVGProps<SVGSVGElement> {
  size?: number | string;
}
/**
 * dots-six-vertical
 * Phosphor
 * @url https://icon-sets.iconify.design/ph
 * @license MIT
 */
export const DotsSixVerticalIcon = (props: DotsSixVerticalIconProps) => {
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
        d="M104 60a12 12 0 1 1-12-12a12 12 0 0 1 12 12m60 12a12 12 0 1 0-12-12a12 12 0 0 0 12 12m-72 44a12 12 0 1 0 12 12a12 12 0 0 0-12-12m72 0a12 12 0 1 0 12 12a12 12 0 0 0-12-12m-72 68a12 12 0 1 0 12 12a12 12 0 0 0-12-12m72 0a12 12 0 1 0 12 12a12 12 0 0 0-12-12"
      />
    </svg>
  );
};
