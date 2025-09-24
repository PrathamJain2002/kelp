const { query } = require('../database/connection');
const logger = require('../utils/logger');

class InsightsService {
	async findOverlappingEvents(startDateIso, endDateIso) {
		try {
			// Validate input dates
			const start = new Date(startDateIso);
			const end = new Date(endDateIso);
			if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) {
				throw new Error('Invalid date range');
			}

			// Find distinct overlapping event pairs within the window
			// Conditions:
			// 1) Both events intersect the requested window
			// 2) Events overlap each other: LEAST(a.end, b.end) > GREATEST(a.start, b.start)
			// 3) Deduplicate by ordering event_id (a < b)
			const sql = `
				SELECT
					a.event_id   AS a_id,
					a.event_name AS a_name,
					a.start_date AS a_start,
					a.end_date   AS a_end,
					b.event_id   AS b_id,
					b.event_name AS b_name,
					b.start_date AS b_start,
					b.end_date   AS b_end,
					EXTRACT(EPOCH FROM (
						LEAST(a.end_date, b.end_date) - GREATEST(a.start_date, b.start_date)
					)) / 60 AS overlap_minutes
				FROM historical_events a
				JOIN historical_events b
				  ON a.event_id < b.event_id
				WHERE
					-- both intersect the requested window
					a.end_date >= $1 AND a.start_date <= $2 AND
					b.end_date >= $1 AND b.start_date <= $2 AND
					-- pair overlaps each other strictly (positive duration)
					LEAST(a.end_date, b.end_date) > GREATEST(a.start_date, b.start_date)
				ORDER BY GREATEST(a.start_date, b.start_date) ASC;
			`;
			const params = [start.toISOString(), end.toISOString()];
			const result = await query(sql, params);

			const formatted = result.rows
				.filter(r => r.overlap_minutes > 0)
				.map(r => ({
					overlappingEventPairs: [
						{
							event_id: r.a_id,
							event_name: r.a_name,
							start_date: r.a_start,
							end_date: r.a_end
						},
						{
							event_id: r.b_id,
							event_name: r.b_name,
							start_date: r.b_start,
							end_date: r.b_end
						}
					],
					overlap_duration_minutes: Math.floor(r.overlap_minutes)
				}));

			return formatted;
		} catch (error) {
			logger.error('Error finding overlapping events:', error);
			throw error;
		}
	}

	// Find the largest temporal gap with details within [startDateIso, endDateIso]
	async findLargestTemporalGap(startDateIso, endDateIso) {
		try {
			const windowStart = new Date(startDateIso);
			const windowEnd = new Date(endDateIso);
			if (isNaN(windowStart.getTime()) || isNaN(windowEnd.getTime()) || windowStart >= windowEnd) {
				throw new Error('Invalid date range');
			}

			// Get all events that intersect the window
			const sql = `
				SELECT event_id, event_name, start_date, end_date
				FROM historical_events
				WHERE end_date >= $1 AND start_date <= $2
				ORDER BY start_date ASC
			`;
			const { rows } = await query(sql, [windowStart.toISOString(), windowEnd.toISOString()]);

			if (!rows || rows.length === 0) {
				return {
					largestGap: {
						startOfGap: windowStart.toISOString(),
						endOfGap: windowEnd.toISOString(),
						durationMinutes: Math.floor((windowEnd - windowStart) / 60000),
						precedingEvent: null,
						succeedingEvent: null
					},
					message: 'No events found. Entire range is a gap.'
				};
			}

			// Clamp events to window and create intervals
			const intervals = rows.map(e => ({
				start: new Date(Math.max(new Date(e.start_date).getTime(), windowStart.getTime())),
				end: new Date(Math.min(new Date(e.end_date).getTime(), windowEnd.getTime())),
				orig: e
			})).filter(iv => iv.start < iv.end);

			if (intervals.length === 0) {
				return {
					largestGap: {
						startOfGap: windowStart.toISOString(),
						endOfGap: windowEnd.toISOString(),
						durationMinutes: Math.floor((windowEnd - windowStart) / 60000),
						precedingEvent: null,
						succeedingEvent: null
					},
					message: 'No events overlap the window. Entire range is a gap.'
				};
			}

			// Merge overlapping intervals to compute covered periods
			intervals.sort((a, b) => a.start - b.start);
			const merged = [];
			let current = { start: intervals[0].start, end: intervals[0].end };
			for (let i = 1; i < intervals.length; i++) {
				const iv = intervals[i];
				if (iv.start <= current.end) {
					// overlap, extend end
					if (iv.end > current.end) current.end = iv.end;
				} else {
					merged.push(current);
					current = { start: iv.start, end: iv.end };
				}
			}
			merged.push(current);

			// Compute gaps between merged intervals including leading and trailing
			let largestGap = null;
			const considerGap = (gapStart, gapEnd) => {
				const minutes = Math.floor((gapEnd - gapStart) / 60000);
				if (minutes > 0) {
					if (!largestGap || minutes > largestGap.durationMinutes) {
						largestGap = { startOfGap: gapStart, endOfGap: gapEnd, durationMinutes: minutes };
					}
				}
			};

			// Leading gap
			if (merged[0].start > windowStart) considerGap(windowStart, merged[0].start);
			// Middle gaps
			for (let i = 0; i < merged.length - 1; i++) {
				const gapStart = merged[i].end;
				const gapEnd = merged[i + 1].start;
				if (gapEnd > gapStart) considerGap(gapStart, gapEnd);
			}
			// Trailing gap
			if (merged[merged.length - 1].end < windowEnd) considerGap(merged[merged.length - 1].end, windowEnd);

			if (!largestGap) {
				return { largestGap: null, message: 'No significant temporal gaps found within the specified range, or too few events.' };
			}

			// Find nearest preceding and succeeding events relative to the gap
			let precedingEvent = null;
			let succeedingEvent = null;
			for (const e of rows) {
				if (!precedingEvent || new Date(e.end_date) > new Date(precedingEvent.end_date)) {
					if (new Date(e.end_date) <= largestGap.startOfGap) precedingEvent = e;
				}
				if (!succeedingEvent || new Date(e.start_date) < new Date(succeedingEvent.start_date)) {
					if (new Date(e.start_date) >= largestGap.endOfGap) succeedingEvent = e;
				}
			}

			return {
				largestGap: {
					startOfGap: new Date(largestGap.startOfGap).toISOString(),
					endOfGap: new Date(largestGap.endOfGap).toISOString(),
					durationMinutes: largestGap.durationMinutes,
					precedingEvent: precedingEvent ? {
						event_id: precedingEvent.event_id,
						event_name: precedingEvent.event_name,
						end_date: new Date(precedingEvent.end_date).toISOString()
					} : null,
					succeedingEvent: succeedingEvent ? {
						event_id: succeedingEvent.event_id,
						event_name: succeedingEvent.event_name,
						start_date: new Date(succeedingEvent.start_date).toISOString()
					} : null
				},
				message: 'Largest temporal gap identified.'
			};
		} catch (error) {
			logger.error('Error finding largest temporal gap:', error);
			throw error;
		}
	}

	// Find shortest temporal path from source to target event following parent-child relationships
	async findEventInfluencePath(sourceEventId, targetEventId) {
		try {
			// Validate UUIDs
			const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
			if (!uuidRegex.test(sourceEventId) || !uuidRegex.test(targetEventId)) {
				throw new Error('Invalid UUID format for sourceEventId or targetEventId');
			}

			if (sourceEventId === targetEventId) {
				return {
					sourceEventId: sourceEventId,
					targetEventId: targetEventId,
					shortestPath: [],
					totalDurationMinutes: 0,
					message: 'Source and target events are the same'
				};
			}

			// Get all events to build the graph
			const allEventsQuery = `
				SELECT event_id, event_name, start_date, end_date, parent_event_id, 
					   EXTRACT(EPOCH FROM (end_date - start_date))/60 as duration_minutes
				FROM historical_events
				ORDER BY start_date
			`;
			const { rows: allEvents } = await query(allEventsQuery);

			// Check if both events exist
			const sourceEvent = allEvents.find(e => e.event_id === sourceEventId);
			const targetEvent = allEvents.find(e => e.event_id === targetEventId);

			if (!sourceEvent) {
				throw new Error(`Source event with ID ${sourceEventId} not found`);
			}
			if (!targetEvent) {
				throw new Error(`Target event with ID ${targetEventId} not found`);
			}

			// Build adjacency list (parent -> children)
			const graph = new Map();
			for (const event of allEvents) {
				if (!graph.has(event.event_id)) {
					graph.set(event.event_id, []);
				}
				if (event.parent_event_id) {
					if (!graph.has(event.parent_event_id)) {
						graph.set(event.parent_event_id, []);
					}
					graph.get(event.parent_event_id).push({
						eventId: event.event_id,
						eventName: event.event_name,
						startDate: event.start_date,
						endDate: event.end_date,
						durationMinutes: parseFloat(event.duration_minutes) || 0
					});
				}
			}

			// Use BFS to find shortest path
			const queue = [{ eventId: sourceEventId, path: [], totalDuration: 0 }];
			const visited = new Set();

			while (queue.length > 0) {
				const { eventId, path, totalDuration } = queue.shift();

				if (eventId === targetEventId) {
					// Add the target event to the path
					const targetEventData = allEvents.find(e => e.event_id === targetEventId);
					const sourceEventData = allEvents.find(e => e.event_id === sourceEventId);
					
					// Build the complete path including source and target
					const finalPath = [{
						event_id: sourceEventId,
						event_name: sourceEventData?.event_name || 'Unknown',
						duration_minutes: parseFloat(sourceEventData?.duration_minutes) || 0
					}, ...path, {
						event_id: targetEventId,
						event_name: targetEventData?.event_name || 'Unknown',
						duration_minutes: parseFloat(targetEventData?.duration_minutes) || 0
					}];
					
					return {
						sourceEventId: sourceEventId,
						targetEventId: targetEventId,
						shortestPath: finalPath,
						totalDurationMinutes: totalDuration + (parseFloat(targetEventData?.duration_minutes) || 0),
						message: 'Shortest temporal path found from source to target event.'
					};
				}

				if (visited.has(eventId)) {
					continue;
				}
				visited.add(eventId);

				// Add current event to path if it's not the source
				const currentEventData = allEvents.find(e => e.event_id === eventId);
				const currentPath = eventId === sourceEventId ? [] : [...path, {
					event_id: eventId,
					event_name: currentEventData?.event_name || 'Unknown',
					duration_minutes: parseFloat(currentEventData?.duration_minutes) || 0
				}];

				// Explore children
				const children = graph.get(eventId) || [];
				for (const child of children) {
					if (!visited.has(child.eventId)) {
						queue.push({
							eventId: child.eventId,
							path: currentPath,
							totalDuration: totalDuration + child.durationMinutes
						});
					}
				}

				// Also explore parent (reverse direction)
				const currentEvent = allEvents.find(e => e.event_id === eventId);
				if (currentEvent && currentEvent.parent_event_id && !visited.has(currentEvent.parent_event_id)) {
					const parentEvent = allEvents.find(e => e.event_id === currentEvent.parent_event_id);
					queue.push({
						eventId: currentEvent.parent_event_id,
						path: currentPath,
						totalDuration: totalDuration + (parseFloat(currentEvent.duration_minutes) || 0)
					});
				}
			}

			// No path found
			return {
				sourceEventId: sourceEventId,
				targetEventId: targetEventId,
				shortestPath: [],
				totalDurationMinutes: 0,
				message: 'No temporal path found from source to target event.'
			};

		} catch (error) {
			logger.error('Error finding event influence path:', error);
			throw error;
		}
	}
}

module.exports = InsightsService;
