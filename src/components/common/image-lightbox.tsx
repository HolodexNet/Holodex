import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "cn"

import { XIcon } from "@/components/icons"
import {
  Dialog,
  DialogClose,
  DialogOverlay,
  DialogPortal,
  DialogTrigger,
} from "@/components/ui/dialog"
import { useT } from "@/lib/i18n"

/** An image that fills the window when clicked. Works inside other dialogs. */
export function ImageLightbox({
  src,
  title,
  className,
  onError,
}: {
  src: string
  /** Names the enlarged view for screen readers. */
  title: string
  className?: string
  onError?: () => void
}) {
  const { t } = useT()
  return (
    <Dialog>
      <DialogTrigger
        aria-label={t("component.placeholderVideo.enlargeImage")}
        className="block w-full cursor-zoom-in rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <img
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          onError={onError}
          className={cn("w-full rounded-xl object-contain", className)}
        />
      </DialogTrigger>
      <DialogPortal>
        {/* Base UI skips the backdrop of a nested dialog unless forced. */}
        <DialogOverlay forceRender className="bg-black/90" />
        <DialogPrimitive.Popup
          aria-label={title}
          className="fixed inset-0 z-50 duration-100 outline-none data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
        >
          <DialogClose
            aria-label={t("views.app.close_btn")}
            className="group/lightbox absolute inset-0 cursor-zoom-out p-4 outline-none sm:p-10"
          >
            <img
              src={src}
              alt=""
              referrerPolicy="no-referrer"
              className="size-full object-contain"
            />
            <span className="absolute top-3 right-3 rounded-full bg-black/70 p-2 text-white group-focus-visible/lightbox:ring-3 group-focus-visible/lightbox:ring-ring/50">
              <XIcon className="size-5" />
            </span>
          </DialogClose>
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  )
}
