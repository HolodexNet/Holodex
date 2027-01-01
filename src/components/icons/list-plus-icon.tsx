import * as React from "react";
import type { SVGProps } from "react";
export interface ListPlusIconProps extends SVGProps<SVGSVGElement> {
  size?: number | string;
}
/**
 * list-plus
 * Phosphor
 * @url https://icon-sets.iconify.design/ph
 * @license MIT
 */
export const ListPlusIcon = (props: ListPlusIconProps) => {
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
        d="M32 64a8 8 0 0 1 8-8h176a8 8 0 0 1 0 16H40a8 8 0 0 1-8-8m8 72h176a8 8 0 0 0 0-16H40a8 8 0 0 0 0 16m104 48H40a8 8 0 0 0 0 16h104a8 8 0 0 0 0-16m88 0h-16v-16a8 8 0 0 0-16 0v16h-16a8 8 0 0 0 0 16h16v16a8 8 0 0 0 16 0v-16h16a8 8 0 0 0 0-16"
      />
    </svg>
  );
};
