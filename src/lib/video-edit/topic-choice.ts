/**
 * What can be chosen besides a topic. A video without one is either waiting for
 * the topic rules or was deliberately left without, and the rules only ever
 * touch the first kind.
 */
export const AUTOMATIC = ":automatic"
export const NO_TOPIC = ":none"

export const isTopic = (choice: string) =>
  choice !== AUTOMATIC && choice !== NO_TOPIC

/** The choice behind a video's topic. Only the rules leave no approver, or -1. */
export function topicChoice(current: {
  topic_id: string | null
  topic_approver_id: string | number | null
}): string {
  const { topic_id: topic, topic_approver_id: approver } = current
  if (approver === null || Number(approver) === -1) return AUTOMATIC
  return topic ?? NO_TOPIC
}
