import { PDFDocument } from 'pdf-lib';

export interface SplitRange {
	start: number;
	end: number;
}

export interface SplitResult {
	blob: Blob;
	filename: string;
	range: string;
}

/**
 * Parse range string like "5-10,11-15,20-25" into array of SplitRange objects
 */
export function parseRanges(rangeString: string): SplitRange[] {
	const ranges: SplitRange[] = [];
	const parts = rangeString.split(',').map((s) => s.trim());

	for (const part of parts) {
		if (!part) continue;
		const [start, end] = part.split('-').map((n) => parseInt(n.trim(), 10));

		if (isNaN(start) || isNaN(end) || start < 1 || end < start) {
			throw new Error(`Invalid range: ${part}`);
		}

		ranges.push({ start, end });
	}

	return ranges;
}

/**
 * Validate ranges against the total page count
 */
export function validateRanges(ranges: SplitRange[], totalPages: number): string | null {
	if (ranges.length === 0) {
		return 'No valid ranges provided';
	}

	for (const range of ranges) {
		if (range.start > totalPages) {
			return `Start page ${range.start} exceeds total pages (${totalPages})`;
		}
		if (range.end > totalPages) {
			return `End page ${range.end} exceeds total pages (${totalPages})`;
		}
	}

	return null;
}

/**
 * Split a PDF file based on provided ranges
 */
export async function splitPDF(file: File, ranges: SplitRange[]): Promise<SplitResult[]> {
	const arrayBuffer = await file.arrayBuffer();
	const pdfDoc = await PDFDocument.load(arrayBuffer);
	const totalPages = pdfDoc.getPageCount();

	// Validate ranges
	const validationError = validateRanges(ranges, totalPages);
	if (validationError) {
		throw new Error(validationError);
	}

	const results: SplitResult[] = [];

	// Create a new PDF for each range
	for (const range of ranges) {
		const newPdf = await PDFDocument.create();

		// Copy pages from the original PDF (pages are 0-indexed in pdf-lib)
		const pageIndices = Array.from(
			{ length: range.end - range.start + 1 },
			(_, i) => range.start - 1 + i
		);

		const copiedPages = await newPdf.copyPages(pdfDoc, pageIndices);
		copiedPages.forEach((page) => newPdf.addPage(page));

		// Generate the PDF bytes
		const pdfBytes = await newPdf.save();
		const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });

		// Generate filename: [original_filename]split[range].pdf
		const originalName = file.name.replace(/\.pdf$/i, '');
		const filename = `${originalName}_split_${range.start}-${range.end}.pdf`;

		results.push({
			blob,
			filename,
			range: `${range.start}-${range.end}`
		});
	}

	return results;
}

/**
 * Get the total page count of a PDF file
 */
export async function getPDFPageCount(file: File): Promise<number> {
	const arrayBuffer = await file.arrayBuffer();
	const pdfDoc = await PDFDocument.load(arrayBuffer);
	return pdfDoc.getPageCount();
}

/**
 * Get preview images for first and last pages of a range
 * This returns data URLs that can be used in img src
 */
export async function getPagePreviews(
	file: File,
	range: SplitRange
): Promise<{ first: string; last: string }> {
	// For preview, we'd need to use PDF.js for rendering
	// This is a placeholder - implementing full preview would require pdf.js
	return {
		first: '',
		last: ''
	};
}

/**
 * Download a single file
 */
export function downloadFile(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	a.click();
	URL.revokeObjectURL(url);
}

/**
 * Download multiple files (triggers sequential downloads)
 */
export function downloadFiles(results: SplitResult[]): void {
	results.forEach((result, index) => {
		// Stagger downloads slightly to avoid browser blocking
		setTimeout(() => {
			downloadFile(result.blob, result.filename);
		}, index * 100);
	});
}
