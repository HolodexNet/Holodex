import type { ComponentChildren } from "preact"
import { useEffect, useRef, useState } from "preact/hooks"
import {
  ChatIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  EditIcon,
  ExitFullscreenIcon,
  FullscreenIcon,
  InfoIcon,
  LayoutIcon,
  LiveEdgeIcon,
  PauseIcon,
  PlayIcon,
  ShareIcon,
  TrashIcon,
  VideoIcon,
  VolumeIcon,
  VolumeOffIcon,
} from "./icons.tsx"

export interface ToolbarProps {
  open: boolean
  onToggle: () => void
  edit: boolean
  fullscreen: boolean
  onPresets: () => void
  onAddVideo: () => void
  onAddChat: () => void
  onEdit: () => void
  onPlayAll: () => void
  onPauseAll: () => void
  onMuteAll: () => void
  onUnmuteAll: () => void
  onSyncLive: () => void
  onShare: () => void
  onClearAll: () => void
  onFullscreen: () => void
  onInfo: () => void
}

const CONFIRM_MS = 4000

interface ButtonProps {
  icon: ComponentChildren
  label: string
  /** Shown beside the icon on wide screens. */
  text?: string
  keys?: string
  onClick: () => void
  active?: boolean
}

function ToolButton({ icon, label, text, keys, onClick, active }: ButtonProps) {
  const title = keys ? `${label} (${keys})` : label
  return (
    <button
      type="button"
      class={`mv-btn mv-tool${active ? " is-active" : ""}`}
      aria-label={label}
      aria-pressed={active}
      title={title}
      onClick={onClick}
    >
      {icon}
      {text && <span class="mv-tool-text">{text}</span>}
    </button>
  )
}

/** Collapsible top bar. Collapsed, only a small handle floats over the stage. */
export function Toolbar(props: ToolbarProps) {
  const [confirming, setConfirming] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const askClear = () => {
    setConfirming(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setConfirming(false), CONFIRM_MS)
  }

  if (!props.open) {
    return (
      <button
        type="button"
        class="mv-btn mv-collapsed-handle"
        onClick={props.onToggle}
        aria-label="Show toolbar"
        title="Show toolbar"
      >
        <ChevronDownIcon /> <span>Menu</span>
      </button>
    )
  }

  return (
    <div class="mv-toolbar" role="toolbar" aria-label="Multiview">
      <a class="mv-home" href="/" title="Home" aria-label="Holodex home">
        <img src="/logo.svg" alt="" width="22" height="22" />
      </a>
      <span class="mv-sep" />
      <ToolButton
        icon={<LayoutIcon />}
        label="Layout presets"
        text="Layouts"
        onClick={props.onPresets}
      />
      <ToolButton
        icon={<VideoIcon />}
        label="Add video"
        text="Add video"
        keys="A"
        onClick={props.onAddVideo}
      />
      <ToolButton
        icon={<ChatIcon />}
        label="Add chat"
        text="Add chat"
        onClick={props.onAddChat}
      />
      <ToolButton
        icon={<EditIcon />}
        label="Edit layout"
        text="Edit"
        keys="E"
        active={props.edit}
        onClick={props.onEdit}
      />
      <span class="mv-sep" />
      <ToolButton
        icon={<PlayIcon />}
        label="Play all"
        onClick={props.onPlayAll}
      />
      <ToolButton
        icon={<PauseIcon />}
        label="Pause all"
        onClick={props.onPauseAll}
      />
      <ToolButton
        icon={<VolumeOffIcon />}
        label="Mute all"
        keys="M"
        onClick={props.onMuteAll}
      />
      <ToolButton
        icon={<VolumeIcon />}
        label="Unmute all"
        keys="M"
        onClick={props.onUnmuteAll}
      />
      <ToolButton
        icon={<LiveEdgeIcon />}
        label="Sync live: jump every live stream to its live edge"
        onClick={props.onSyncLive}
      />
      <span class="mv-sep" />
      <ToolButton
        icon={<ShareIcon />}
        label="Copy permalink"
        text="Share"
        onClick={props.onShare}
      />
      {confirming ? (
        <span class="mv-confirm" role="group" aria-label="Confirm clear all">
          <span>Clear all?</span>
          <button
            type="button"
            class="mv-btn mv-btn-danger"
            onClick={() => {
              setConfirming(false)
              props.onClearAll()
            }}
          >
            Clear
          </button>
          <button
            type="button"
            class="mv-btn"
            onClick={() => setConfirming(false)}
          >
            Cancel
          </button>
        </span>
      ) : (
        <ToolButton
          icon={<TrashIcon />}
          label="Clear all videos and chats"
          onClick={askClear}
        />
      )}
      <span class="mv-spacer" />
      <ToolButton
        icon={props.fullscreen ? <ExitFullscreenIcon /> : <FullscreenIcon />}
        label={props.fullscreen ? "Exit fullscreen" : "Fullscreen"}
        keys="F"
        onClick={props.onFullscreen}
      />
      <ToolButton
        icon={<InfoIcon />}
        label="About this page"
        onClick={props.onInfo}
      />
      <ToolButton
        icon={<ChevronUpIcon />}
        label="Hide toolbar"
        onClick={props.onToggle}
      />
    </div>
  )
}
