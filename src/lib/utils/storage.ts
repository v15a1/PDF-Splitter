export interface SplitHistoryItem {
	id: string;
	filename: string;
	ranges: string;
	timestamp: number;
	totalPages: number;
	splitCount: number;
}

const STORAGE_KEY = 'pdf-splitter-history';
const MAX_HISTORY_ITEMS = 50;

/**
 * Load split history from localStorage
 */
export function loadHistory(): SplitHistoryItem[] {
	try {
		const stored = localStorage.getItem(STORAGE_KEY);
		if (!stored) return [];
		return JSON.parse(stored);
	} catch (error) {
		console.error('Error loading history:', error);
		return [];
	}
}

/**
 * Save a new split to history
 */
export function saveToHistory(item: Omit<SplitHistoryItem, 'id' | 'timestamp'>): void {
	try {
		const history = loadHistory();

		const newItem: SplitHistoryItem = {
			...item,
			id: crypto.randomUUID(),
			timestamp: Date.now()
		};

		// Add to beginning of array
		history.unshift(newItem);

		// Keep only the most recent items
		const trimmedHistory = history.slice(0, MAX_HISTORY_ITEMS);

		localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmedHistory));
	} catch (error) {
		console.error('Error saving to history:', error);
	}
}

/**
 * Clear all history
 */
export function clearHistory(): void {
	try {
		localStorage.removeItem(STORAGE_KEY);
	} catch (error) {
		console.error('Error clearing history:', error);
	}
}

/**
 * Delete a specific history item
 */
export function deleteHistoryItem(id: string): void {
	try {
		const history = loadHistory();
		const filtered = history.filter((item) => item.id !== id);
		localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
	} catch (error) {
		console.error('Error deleting history item:', error);
	}
}

/**
 * Format timestamp for display
 */
export function formatTimestamp(timestamp: number): string {
	const date = new Date(timestamp);
	const now = new Date();
	const diffMs = now.getTime() - date.getTime();
	const diffMins = Math.floor(diffMs / 60000);
	const diffHours = Math.floor(diffMs / 3600000);
	const diffDays = Math.floor(diffMs / 86400000);

	if (diffMins < 1) return 'Just now';
	if (diffMins < 60) return `${diffMins} min${diffMins > 1 ? 's' : ''} ago`;
	if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
	if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;

	return date.toLocaleDateString();
}
