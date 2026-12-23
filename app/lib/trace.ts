// Work done by the console, drawn on its own track in the Performance panel.
// console.timeStamp costs next to nothing unless a recording is running, and
// unlike performance.measure it leaves nothing behind in the page's timeline.

type TrackColor = 'primary' | 'secondary' | 'tertiary'

type TimeStamp = (
  label: string,
  start?: number,
  end?: number,
  track?: string,
  group?: string,
  color?: TrackColor,
) => void

/** Record a span from `start` (performance.now()) to now under the Hyperbliss group. */
export function trace(track: 'shell' | 'agent', label: string, start: number): void {
  const timeStamp = console.timeStamp as TimeStamp | undefined
  timeStamp?.call(
    console,
    label,
    start,
    performance.now(),
    track,
    'Hyperbliss',
    track === 'agent' ? 'tertiary' : 'secondary',
  )
}
