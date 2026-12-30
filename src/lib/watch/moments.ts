import type { VideoComment, VideoSong } from "../types.ts"
import { parseSetlist } from "../video-edit/setlist.ts"

/** A point in a video that people left timestamps for. */
export interface VideoMoment {
  /** Seconds. */
  time: number
  /** The clearest thing anyone wrote about it, or empty if nobody did. */
  text: string
  /** Keys of the comments that point here, one per comment. */
  comments: string[]
}

interface Mention {
  time: number
  text: string
  comment: string
  /** How many timestamps its comment has. Long lists tend to be chapters. */
  stamps: number
}

/** Timestamps further apart than this are about different things. */
const GAP_SECONDS = 15
/** Without a limit, a dense list of chapters would run together into one. */
const SPAN_SECONDS = 40
/** Near its start, a song already says what is happening. */
const SONG_SECONDS = 20

const CHAPTERS = 3
const CHATTER = /clip\s?(?:it|this)|[!?！？]{3}/i

function labelScore({ text, stamps }: Mention): number {
  return (
    (stamps >= CHAPTERS ? 2 : 0) -
    (CHATTER.test(text) ? 3 : 0) -
    (text.length < 3 ? 3 : 0) -
    text.length / 60
  )
}

function toMoment(cluster: Mention[]): VideoMoment {
  const labels = cluster
    .filter((mention) => mention.text)
    .sort((a, b) => labelScore(b) - labelScore(a))
  return {
    // Early in the cluster, as people write down a moment after it has passed.
    time: cluster[Math.floor(cluster.length / 3)].time,
    text: labels[0]?.text ?? "",
    comments: [...new Set(cluster.map((mention) => mention.comment))],
  }
}

/** Groups the timestamps in a video's comments into moments, in time order. */
export function buildMoments(
  comments: readonly VideoComment[],
  songs: readonly Pick<VideoSong, "start">[],
  duration: number
): VideoMoment[] {
  const mentions = comments
    .flatMap(({ comment_key: comment, message }) => {
      const entries = parseSetlist(message)
      return entries.map(({ start, text }) => ({
        time: start,
        text,
        comment,
        stamps: entries.length,
      }))
    })
    .filter(({ time }) => time < duration)
    .sort((a, b) => a.time - b.time)

  const clusters: Mention[][] = []
  for (const mention of mentions) {
    const cluster = clusters.at(-1)
    if (
      cluster &&
      mention.time - cluster.at(-1)!.time <= GAP_SECONDS &&
      mention.time - cluster[0].time <= SPAN_SECONDS
    )
      cluster.push(mention)
    else clusters.push([mention])
  }

  return clusters
    .map(toMoment)
    .filter(
      (moment) =>
        (moment.text || moment.comments.length > 1) &&
        !songs.some(
          ({ start }) => Math.abs(start - moment.time) <= SONG_SECONDS
        )
    )
}

export type TimelineItem =
  | { kind: "song"; time: number; song: VideoSong }
  | { kind: "moment"; time: number; moment: VideoMoment }

export function buildTimeline(
  moments: readonly VideoMoment[],
  songs: readonly VideoSong[]
): TimelineItem[] {
  return [
    ...songs.map((song) => ({
      kind: "song" as const,
      time: song.start,
      song,
    })),
    ...moments.map((moment) => ({
      kind: "moment" as const,
      time: moment.time,
      moment,
    })),
  ].sort((a, b) => a.time - b.time)
}

/**
 * What a pointer at this time is on: the nearest thing within reach, or else the
 * song being sung.
 */
export function timelineItemAt(
  timeline: readonly TimelineItem[],
  seconds: number,
  reach: number
): TimelineItem | null {
  let nearest: TimelineItem | null = null
  let singing: TimelineItem | null = null
  for (const item of timeline) {
    const distance = Math.abs(item.time - seconds)
    if (
      distance <= reach &&
      (!nearest || distance < Math.abs(nearest.time - seconds))
    )
      nearest = item
    if (
      item.kind === "song" &&
      seconds >= item.song.start &&
      seconds < item.song.end
    )
      singing = item
  }
  return nearest ?? singing
}

/** The next or previous thing on the timeline, for stepping through it. */
export function timelineStep(
  timeline: readonly TimelineItem[],
  seconds: number,
  direction: 1 | -1
): TimelineItem | undefined {
  return direction === 1
    ? timeline.find((item) => item.time > seconds + 1)
    : // Playback runs on past the start of an item, so going back has to skip it.
      timeline.findLast((item) => item.time < seconds - 3)
}
