import * as React from "react";
import type { SVGProps } from "react";
export interface CalendarPlusFillIconProps extends SVGProps<SVGSVGElement> {
  size?: number | string;
}
/**
 * calendar-plus-fill
 * Phosphor
 * @url https://icon-sets.iconify.design/ph
 * @license MIT
 */
export const CalendarPlusFillIcon = (props: CalendarPlusFillIconProps) => {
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
        d="M208 32h-24v-8a8 8 0 0 0-16 0v8H88v-8a8 8 0 0 0-16 0v8H48a16 16 0 0 0-16 16v160a16 16 0 0 0 16 16h160a16 16 0 0 0 16-16V48a16 16 0 0 0-16-16m-56 128h-16v16a8 8 0 0 1-16 0v-16h-16a8 8 0 0 1 0-16h16v-16a8 8 0 0 1 16 0v16h16a8 8 0 0 1 0 16M48 80V48h24v8a8 8 0 0 0 16 0v-8h80v8a8 8 0 0 0 16 0v-8h24v32Z"
      />
    </svg>
  );
};
