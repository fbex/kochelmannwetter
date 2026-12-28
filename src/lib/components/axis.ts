/** The time axis below the temperature curves. The same in the view of one place and of all. */
import { formatTime } from '../format/format.ts';
import { TIMELINE_HOURS } from '../weather/timeline.ts';

const HOUR = 3_600_000;
const QUARTER = HOUR / 4;

/** Distance of the axis from both sides. It is as wide as the text, see --page-width in app.css. */
export function axisPadding(width: number): number {
	const pageWidth = Math.min(Math.max(1180, width * 0.6), 1560);
	return Math.max(24, (width - pageWidth) / 2 + Math.max(20, width * 0.04));
}

export interface HourMark {
	time: number;
	/** Hours since the start of the axis. */
	position: number;
	/** Two digits. */
	label: string;
}

/**
 * Marks sit on full local hours, less densely on narrow screens. When the clocks change, a marked
 * hour can be missing or come twice. The second one gets no mark.
 */
export function hourMarks(start: number, timeZone: string | undefined, width: number): HourMark[] {
	const spacing = width < 620 ? 4 : 2;
	const marks: HourMark[] = [];
	// Not every time zone differs from UTC by full hours, but all by full quarters.
	const first = Math.ceil(start / QUARTER) * QUARTER;
	for (let time = first; time <= start + TIMELINE_HOURS * HOUR; time += QUARTER) {
		const [hour, minute] = formatTime(time, timeZone).split(':');
		if (minute !== '00' || Number(hour) % spacing !== 0) continue;
		const previous = marks.at(-1);
		if (previous?.label === hour && time - previous.time <= HOUR) continue;
		marks.push({ time, position: (time - start) / HOUR, label: hour });
	}
	return marks;
}
