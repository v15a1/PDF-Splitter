export interface PDFFile {
	id: string;
	file: File;
	objectUrl: string;
	pageCount: number | null;
	loadingPageCount: boolean;
}

export interface ProcessingState {
	isProcessing: boolean;
	progress: number;
	currentRange: string;
	error: string | null;
}
