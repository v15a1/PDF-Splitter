<script lang="ts">
	import type { PDFFile, ProcessingState } from '$lib/types';
	import { downloadFiles, getPDFPageCount, parseRanges, splitPDF } from '$lib/utils/pdfSplitter';
	import {
		clearHistory,
		deleteHistoryItem,
		formatTimestamp,
		loadHistory,
		saveToHistory,
		type SplitHistoryItem
	} from '$lib/utils/storage';
	import { onMount } from 'svelte';

	// State using Svelte 5 Runes
	let files = $state<PDFFile[]>([]);
	let selectedFileId = $state<string | null>(null);
	let rangeInput = $state<string>('');
	let processingState = $state<ProcessingState>({
		isProcessing: false,
		progress: 0,
		currentRange: '',
		error: null
	});
	let history = $state<SplitHistoryItem[]>([]);
	let showHistory = $state<boolean>(false);

	// Derived state
	const selectedFile = $derived(files.find((f) => f.id === selectedFileId) || null);
	const isRangeValid = $derived.by(() => {
		if (!rangeInput.trim()) return false;
		try {
			const ranges = parseRanges(rangeInput);
			return ranges.length > 0;
		} catch {
			return false;
		}
	});

	// Load history on mount
	onMount(() => {
		history = loadHistory();

		// Cleanup object URLs on unmount
		return () => {
			files.forEach((file) => {
				URL.revokeObjectURL(file.objectUrl);
			});
		};
	});

	// Handle file selection
	async function handleFileSelect(event: Event): Promise<void> {
		const input = event.target as HTMLInputElement;
		if (!input.files || input.files.length === 0) return;

		const newFiles: PDFFile[] = [];

		for (const file of Array.from(input.files)) {
			if (file.type !== 'application/pdf') continue;

			const pdfFile: PDFFile = {
				id: crypto.randomUUID(),
				file,
				objectUrl: URL.createObjectURL(file),
				pageCount: null,
				loadingPageCount: true
			};

			newFiles.push(pdfFile);

			// Load page count asynchronously
			getPDFPageCount(file)
				.then((count) => {
					const fileIndex = files.findIndex((f) => f.id === pdfFile.id);
					if (fileIndex !== -1) {
						files[fileIndex].pageCount = count;
						files[fileIndex].loadingPageCount = false;
					}
				})
				.catch((error) => {
					console.error('Error loading page count:', error);
					const fileIndex = files.findIndex((f) => f.id === pdfFile.id);
					if (fileIndex !== -1) {
						files[fileIndex].loadingPageCount = false;
					}
				});
		}

		files = [...files, ...newFiles];

		// Auto-select first file if none selected
		if (!selectedFileId && newFiles.length > 0) {
			selectedFileId = newFiles[0].id;
		}

		// Reset input to allow selecting the same file again
		input.value = '';
	}

	// Remove a file from the list
	function removeFile(id: string): void {
		const file = files.find((f) => f.id === id);
		if (file) {
			URL.revokeObjectURL(file.objectUrl);
		}

		files = files.filter((f) => f.id !== id);

		if (selectedFileId === id) {
			selectedFileId = files.length > 0 ? files[0].id : null;
		}
	}

	// Handle split operation
	async function handleSplit(): Promise<void> {
		if (!selectedFile || !isRangeValid) return;

		processingState = {
			isProcessing: true,
			progress: 0,
			currentRange: '',
			error: null
		};

		try {
			const ranges = parseRanges(rangeInput);

			// Validate page count is loaded
			if (selectedFile.pageCount === null) {
				throw new Error('Page count not loaded yet. Please wait.');
			}

			processingState.currentRange = 'Splitting PDF...';
			const results = await splitPDF(selectedFile.file, ranges);

			processingState.progress = 80;
			processingState.currentRange = 'Preparing downloads...';

			// Download all split PDFs
			downloadFiles(results);

			processingState.progress = 100;

			// Save to history
			saveToHistory({
				filename: selectedFile.file.name,
				ranges: rangeInput,
				totalPages: selectedFile.pageCount,
				splitCount: results.length
			});

			// Reload history
			history = loadHistory();

			// Reset state
			setTimeout(() => {
				processingState = {
					isProcessing: false,
					progress: 0,
					currentRange: '',
					error: null
				};
			}, 1000);
		} catch (error) {
			processingState = {
				isProcessing: false,
				progress: 0,
				currentRange: '',
				error: error instanceof Error ? error.message : 'An error occurred'
			};
		}
	}

	// Apply range from history
	function applyHistoryRange(item: SplitHistoryItem): void {
		rangeInput = item.ranges;
		showHistory = false;
	}

	// Clear all history
	function handleClearHistory(): void {
		if (confirm('Are you sure you want to clear all history?')) {
			clearHistory();
			history = [];
		}
	}

	// Delete single history item
	function handleDeleteHistoryItem(id: string): void {
		deleteHistoryItem(id);
		history = loadHistory();
	}

	// Format file size
	function formatFileSize(bytes: number): string {
		if (bytes < 1024) return bytes + ' B';
		if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
		return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
	}
</script>

<div class="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
	<div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
		<!-- Header -->
		<div class="mb-8 text-center">
			<h1 class="mb-2 text-4xl font-bold text-white">PDF Splitter</h1>
			<p class="text-lg text-purple-200">Split your PDFs with ease • Client-side • Secure</p>
		</div>

		<div class="grid gap-6 lg:grid-cols-3">
			<!-- Left Column - File Upload & List -->
			<div class="lg:col-span-1">
				<!-- File Upload Card -->
				<div class="mb-6 rounded-xl bg-white/10 p-6 backdrop-blur-lg">
					<h2 class="mb-4 text-xl font-semibold text-white">Upload PDFs</h2>

					<label
						class="flex cursor-pointer flex-col items-center rounded-lg border-2 border-dashed border-purple-400/50 bg-purple-500/10 px-4 py-8 transition hover:border-purple-400 hover:bg-purple-500/20"
					>
						<svg
							class="mb-3 h-12 w-12 text-purple-300"
							fill="none"
							stroke="currentColor"
							viewBox="0 0 24 24"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
							/>
						</svg>
						<span class="text-sm font-medium text-purple-200">Choose PDF Files</span>
						<span class="mt-1 text-xs text-purple-300">or drag and drop</span>
						<input
							type="file"
							accept=".pdf,application/pdf"
							multiple
							class="hidden"
							onchange={handleFileSelect}
						/>
					</label>

					<p class="mt-3 text-xs text-purple-300">Supports files up to 500 MB</p>
				</div>

				<!-- File List -->
				{#if files.length > 0}
					<div class="rounded-xl bg-white/10 p-6 backdrop-blur-lg">
						<div class="mb-4 flex items-center justify-between">
							<h3 class="text-lg font-semibold text-white">Files ({files.length})</h3>
						</div>

						<div class="space-y-2">
							{#each files as file (file.id)}
								<div
									class="group rounded-lg p-3 transition {selectedFileId === file.id
										? 'bg-purple-500/30 ring-2 ring-purple-400'
										: 'bg-white/5 hover:bg-white/10'}"
								>
									<div class="flex items-start justify-between">
										<button
											class="min-w-0 flex-1 text-left"
											onclick={() => (selectedFileId = file.id)}
											type="button"
										>
											<p class="truncate text-sm font-medium text-white" title={file.file.name}>
												{file.file.name}
											</p>
											<div class="mt-1 flex items-center gap-3 text-xs text-purple-300">
												<span>{formatFileSize(file.file.size)}</span>
												{#if file.loadingPageCount}
													<span class="animate-pulse">Loading pages...</span>
												{:else if file.pageCount !== null}
													<span>{file.pageCount} pages</span>
												{/if}
											</div>
										</button>
										<button
											onclick={(e) => {
												e.stopPropagation();
												removeFile(file.id);
											}}
											class="ml-2 text-red-400 opacity-0 transition group-hover:opacity-100 hover:text-red-300"
											type="button"
											aria-label="Remove file"
										>
											<svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
												<path
													stroke-linecap="round"
													stroke-linejoin="round"
													stroke-width="2"
													d="M6 18L18 6M6 6l12 12"
												/>
											</svg>
										</button>
									</div>
								</div>
							{/each}
						</div>
					</div>
				{/if}
			</div>

			<!-- Right Column - Split Configuration -->
			<div class="lg:col-span-2">
				<div class="rounded-xl bg-white/10 p-6 backdrop-blur-lg">
					<h2 class="mb-6 text-xl font-semibold text-white">Split Configuration</h2>

					{#if selectedFile}
						<!-- Selected File Info -->
						<div class="mb-6 rounded-lg bg-purple-500/20 p-4">
							<p class="text-sm font-medium text-purple-200">Splitting</p>
							<p class="text-lg font-semibold text-white">{selectedFile.file.name}</p>
							{#if selectedFile.pageCount !== null}
								<p class="mt-1 text-sm text-purple-300">
									Total pages: {selectedFile.pageCount}
								</p>
							{/if}
						</div>

						<!-- Range Input -->
						<div class="mb-6">
							<label for="range-input" class="mb-2 block text-sm font-medium text-white">
								Page Ranges
								<span class="ml-2 text-xs text-purple-300">(e.g., 1-5,10-15,20-25)</span>
							</label>
							<input
								id="range-input"
								type="text"
								bind:value={rangeInput}
								placeholder="1-5,10-15,20-25"
								class="w-full rounded-lg border border-purple-400/30 bg-white/5 px-4 py-3 text-white placeholder-purple-400/50 transition focus:border-purple-400 focus:ring-2 focus:ring-purple-400/50 focus:outline-none"
							/>
							{#if rangeInput && !isRangeValid}
								<p class="mt-2 text-sm text-red-400">
									Invalid range format. Use: start-end,start-end (e.g., 1-5,10-15)
								</p>
							{/if}
						</div>

						<!-- History Button -->
						<div class="mb-6">
							<button
								onclick={() => (showHistory = !showHistory)}
								class="flex items-center gap-2 text-sm text-purple-300 transition hover:text-purple-200"
								type="button"
							>
								<svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
									/>
								</svg>
								{showHistory ? 'Hide' : 'Show'} History
							</button>
						</div>

						<!-- History Panel -->
						{#if showHistory && history.length > 0}
							<div class="mb-6 rounded-lg border border-purple-400/30 bg-white/5 p-4">
								<div class="mb-3 flex items-center justify-between">
									<h3 class="text-sm font-semibold text-white">Recent Splits</h3>
									<button
										onclick={handleClearHistory}
										class="text-xs text-red-400 transition hover:text-red-300"
										type="button"
									>
										Clear All
									</button>
								</div>
								<div class="max-h-64 space-y-2 overflow-y-auto">
									{#each history as item (item.id)}
										<div
											class="group flex items-start justify-between rounded border border-purple-400/20 bg-white/5 p-3 transition hover:bg-white/10"
										>
											<button
												onclick={() => applyHistoryRange(item)}
												class="min-w-0 flex-1 text-left"
												type="button"
											>
												<p class="truncate text-sm font-medium text-white">{item.filename}</p>
												<p class="text-xs text-purple-300">
													Ranges: {item.ranges} • {item.splitCount} splits
												</p>
												<p class="mt-1 text-xs text-purple-400">
													{formatTimestamp(item.timestamp)}
												</p>
											</button>
											<button
												onclick={() => handleDeleteHistoryItem(item.id)}
												class="ml-2 text-red-400 opacity-0 transition group-hover:opacity-100 hover:text-red-300"
												type="button"
												aria-label="Delete history item"
											>
												<svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
													<path
														stroke-linecap="round"
														stroke-linejoin="round"
														stroke-width="2"
														d="M6 18L18 6M6 6l12 12"
													/>
												</svg>
											</button>
										</div>
									{/each}
								</div>
							</div>
						{/if}

						<!-- Split Button -->
						<button
							onclick={handleSplit}
							disabled={!isRangeValid ||
								processingState.isProcessing ||
								selectedFile.pageCount === null}
							class="w-full rounded-lg bg-gradient-to-r from-purple-500 to-pink-500 px-6 py-3 font-semibold text-white transition hover:from-purple-600 hover:to-pink-600 disabled:cursor-not-allowed disabled:opacity-50"
							type="button"
						>
							{#if processingState.isProcessing}
								<span class="flex items-center justify-center gap-2">
									<svg class="h-5 w-5 animate-spin" fill="none" viewBox="0 0 24 24">
										<circle
											class="opacity-25"
											cx="12"
											cy="12"
											r="10"
											stroke="currentColor"
											stroke-width="4"
										/>
										<path
											class="opacity-75"
											fill="currentColor"
											d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
										/>
									</svg>
									Processing...
								</span>
							{:else}
								Split PDF
							{/if}
						</button>

						<!-- Processing Status -->
						{#if processingState.isProcessing}
							<div class="mt-4 rounded-lg bg-purple-500/20 p-4">
								<div class="mb-2 flex items-center justify-between text-sm text-white">
									<span>{processingState.currentRange}</span>
									<span>{processingState.progress}%</span>
								</div>
								<div class="h-2 overflow-hidden rounded-full bg-white/10">
									<div
										class="h-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all duration-300"
										style="width: {processingState.progress}%"
									></div>
								</div>
							</div>
						{/if}

						<!-- Error Display -->
						{#if processingState.error}
							<div class="mt-4 rounded-lg border border-red-400/50 bg-red-500/20 p-4">
								<div class="flex items-start gap-3">
									<svg
										class="h-5 w-5 flex-shrink-0 text-red-400"
										fill="none"
										stroke="currentColor"
										viewBox="0 0 24 24"
									>
										<path
											stroke-linecap="round"
											stroke-linejoin="round"
											stroke-width="2"
											d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
										/>
									</svg>
									<div class="flex-1">
										<p class="text-sm font-medium text-red-300">Error</p>
										<p class="mt-1 text-sm text-red-200">{processingState.error}</p>
									</div>
								</div>
							</div>
						{/if}
					{:else}
						<!-- No File Selected -->
						<div class="flex flex-col items-center justify-center py-12 text-center">
							<svg class="mb-4 h-16 w-16 text-purple-300/50" fill="none" viewBox="0 0 24 24">
								<path
									stroke="currentColor"
									stroke-linecap="round"
									stroke-linejoin="round"
									stroke-width="2"
									d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
								/>
							</svg>
							<p class="text-lg text-purple-300">No PDF selected</p>
							<p class="mt-2 text-sm text-purple-400">Upload and select a PDF to start splitting</p>
						</div>
					{/if}
				</div>

				<!-- Instructions Card -->
				<div class="mt-6 rounded-xl bg-white/5 p-6 backdrop-blur-lg">
					<h3 class="mb-3 text-lg font-semibold text-white">How to use</h3>
					<ol class="space-y-2 text-sm text-purple-200">
						<li class="flex gap-3">
							<span
								class="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-purple-500/30 font-semibold"
								>1</span
							>
							<span>Upload one or more PDF files (up to 500 MB each)</span>
						</li>
						<li class="flex gap-3">
							<span
								class="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-purple-500/30 font-semibold"
								>2</span
							>
							<span>Select the PDF you want to split from the list</span>
						</li>
						<li class="flex gap-3">
							<span
								class="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-purple-500/30 font-semibold"
								>3</span
							>
							<span
								>Enter page ranges (e.g., 1-5,10-15,20-25) to split the PDF into multiple parts</span
							>
						</li>
						<li class="flex gap-3">
							<span
								class="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-purple-500/30 font-semibold"
								>4</span
							>
							<span>Click "Split PDF" and files will download to your Downloads folder</span>
						</li>
					</ol>
					<div class="mt-4 rounded-lg bg-green-500/10 p-3">
						<p class="text-xs text-green-300">
							🔒 All processing happens in your browser. Your files never leave your device.
						</p>
					</div>
				</div>
			</div>
		</div>
	</div>
</div>
