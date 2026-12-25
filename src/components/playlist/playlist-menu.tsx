import type { ReactNode } from "react"

import {
  DotsThreeVerticalIcon,
  ExportIcon,
  LinkIcon,
  PencilSimpleIcon,
  TrashIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useT } from "@/lib/i18n"
import { usePlaylistDialog } from "@/stores/playlist-dialog"
import { usePlaylistActions } from "./use-playlist-actions"

/** Everything that can be done to a playlist as a whole. */
export function PlaylistMenu({
  playlist,
  owner = true,
  children,
  variant = "ghost",
  size = "icon-sm",
  className,
}: {
  playlist: { id: number; name: string }
  owner?: boolean
  /** Further items, placed before the ones that delete. */
  children?: ReactNode
  variant?: "ghost" | "outline"
  size?: "icon" | "icon-sm"
  className?: string
}) {
  const { t } = useT()
  const { copyLink, exportCsv } = usePlaylistActions()
  const { open } = usePlaylistDialog.getState()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant={variant}
            size={size}
            className={className}
            aria-label={t("component.videoCard.moreActions")}
          />
        }
      >
        <DotsThreeVerticalIcon className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className="w-60">
        <DropdownMenuItem onClick={() => void copyLink(playlist.id)}>
          <LinkIcon className="text-muted-foreground" />
          {t("playlists.copyLink")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void exportCsv(playlist.id)}>
          <ExportIcon className="text-muted-foreground" />
          {t("playlists.exportCsv")}
        </DropdownMenuItem>
        {owner && (
          <>
            <DropdownMenuItem
              onClick={() => open({ type: "rename", playlist })}
            >
              <PencilSimpleIcon className="text-muted-foreground" />
              {t("component.playlist.menu.rename-playlist")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {children}
            <DropdownMenuItem
              variant="destructive"
              onClick={() => open({ type: "delete", playlist })}
            >
              <TrashIcon />
              {t("component.playlist.menu.delete-playlist")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
