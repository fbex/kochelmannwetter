import type { RadarFrame } from './types.ts';

/**
 * In mm/h. Large areas around rain carry the lowest value the radar knows, 0.12 mm/h. Mostly nothing
 * of it reaches the ground, so neither the texts nor the colours treat it as precipitation.
 */
export const WET_RATE = 0.2;

/** The radar measures every five minutes. An older image means that something is stuck. */
const MAX_AGE = 20 * 60_000;

export interface RadarOutlook {
	/** Whether precipitation falls now. */
	wet: boolean;
	/** The next change, or the end of the forecast if nothing changes before. */
	until: number;
	/** True if nothing changes before the end of the forecast. */
	complete: boolean;
}

/** Index of the frame that is nearest to a moment. */
export function frameIndexAt(frames: RadarFrame[], time: number): number {
	const distances = frames.map((frame) => Math.abs(frame.time - time));
	return distances.indexOf(Math.min(...distances));
}

/** Two neighbouring frames and the weight of the second one, for a smooth passage of time. */
export function blendAt(
	frames: RadarFrame[],
	time: number
): { from: number; to: number; weight: number } {
	const next = frames.findIndex((frame) => frame.time > time);
	if (next === 0) return { from: 0, to: 0, weight: 0 };
	if (next === -1) return { from: frames.length - 1, to: frames.length - 1, weight: 0 };
	const start = frames[next - 1].time;
	return { from: next - 1, to: next, weight: (time - start) / (frames[next].time - start) };
}

export function radarOutlook(frames: RadarFrame[], now: number): RadarOutlook {
	const upcoming = frames.slice(frameIndexAt(frames, now));
	const wet = upcoming[0].rate >= WET_RATE;
	const change = upcoming.find(({ rate }) => rate >= WET_RATE !== wet);
	return {
		wet,
		until: (change ?? upcoming[upcoming.length - 1]).time,
		complete: !change
	};
}

/** Time of the last measurement if it is too old to speak of "now", otherwise null. */
export function outdatedSince(frames: RadarFrame[], now: number): number | null {
	const measured = frames.findLast(({ forecast }) => !forecast)?.time ?? frames[0].time;
	return now - measured > MAX_AGE ? measured : null;
}
