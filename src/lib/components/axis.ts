/** The time axis below the temperature curves. The same in the view of one place and of all. */
import { localHour } from '../format/format.ts';
import { TIMELINE_HOURS } from '../weather/timeline.ts';

const HOUR = 3_600_000;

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

/** Marks sit on full local hours, less densely on narrow screens. */
export function hourMarks(start: number, utcOffsetSeconds: number, width: number): HourMark[] {
	const spacing = (width < 620 ? 4 : 2) * HOUR;
	const offset = utcOffsetSeconds * 1000;
	const marks: HourMark[] = [];
	const first = Math.ceil((start + offset) / spacing) * spacing - offset;
	for (let time = first; time <= start + TIMELINE_HOURS * HOUR; time += spacing) {
		marks.push({
			time,
			position: (time - start) / HOUR,
			label: String(localHour(time, utcOffsetSeconds)).padStart(2, '0')
		});
	}
	return marks;
}
