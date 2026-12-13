<script lang="ts">
	import { goto } from '$app/navigation';

	import {
		appActions,
		type ReportRowSearchMatch
	} from '$lib/features/demo/app-state';

	let reportQuery = $state('');
	let isQuerying = $state(false);
	let queryError = $state('');
	let queryResults = $state<ReportRowSearchMatch[]>([]);
let aiReply = $state('');
let aiReplyError = $state('');
let isReplying = $state(false);

	async function runReportQuery() {
		const query = reportQuery.trim();
		queryError = '';
	aiReplyError = '';
	aiReply = '';
		if (!query) {
			queryResults = [];
			return;
		}

		isQuerying = true;
		try {
			queryResults = await appActions.searchReportRowsWithMiniLm(query, 8);
			if (!queryResults.length) {
				queryError = 'No matching rows found.';
			return;
		}

		isReplying = true;
		try {
			aiReply = await appActions.answerReportQueryWithLocalAi(query, queryResults);
		} catch (error) {
			aiReplyError = error instanceof Error ? error.message : 'Local AI reply failed.';
			}
		} catch (error) {
			queryResults = [];
			queryError = error instanceof Error ? error.message : 'MiniLM search failed.';
		} finally {
		isReplying = false;
			isQuerying = false;
		}
	}
</script>

<section class="query-page">
	<a href="/reports" class="back-link">
		<span class="material-symbols-outlined">arrow_back</span>
		Back to reports
	</a>

	<section class="query-card glass-panel">
		<div class="card-row align-start">
			<div>
				<h1>Ask Reports</h1>
				<p class="query-helper">MiniLM semantic search across all report rows.</p>
			</div>
			<span class="status-pill">MiniLM</span>
		</div>

		<div class="query-row">
			<input
				type="text"
				bind:value={reportQuery}
				placeholder="Ask: fever trend, last prescription, allergy status..."
				onkeydown={(event) => {
					if (event.key === 'Enter') {
						event.preventDefault();
						void runReportQuery();
					}
				}}
			/>
			<button
				type="button"
				class="search-button"
				onclick={() => void runReportQuery()}
				disabled={isQuerying || !reportQuery.trim()}
			>
				{isQuerying ? 'Searching...' : 'Search'}
			</button>
		</div>

		{#if queryError}
			<p class="query-error">{queryError}</p>
		{/if}

		{#if isReplying}
			<section class="answer-card">
				<div class="card-row">
					<h2>Local AI answer</h2>
					<span class="status-pill">Analyzing</span>
				</div>
				<p class="query-helper">Reading matched rows and drafting a human reply...</p>
			</section>
		{:else if aiReply}
			<section class="answer-card">
				<div class="card-row">
					<h2>Local AI answer</h2>
					<span class="status-pill">On-device</span>
				</div>
				<p class="answer-text">{aiReply}</p>
			</section>
		{/if}

		{#if aiReplyError}
			<p class="query-error">{aiReplyError}</p>
		{/if}

		{#if queryResults.length}
			<div class="query-results">
				{#each queryResults as result (`result-${result.id}`)}
					<button
						type="button"
						class="query-result-item"
						onclick={() => {
							appActions.openReport(result.reportId);
							void goto(`/reports/${encodeURIComponent(result.reportId)}`);
						}}
					>
						<div class="card-row align-start">
							<h2>{result.reportTitle}</h2>
							<span class="time-label">Score {Math.round(result.similarity * 100)}%</span>
						</div>
						<p class="query-source">{result.source.replaceAll('_', ' ')} • row {result.rowIndex + 1}</p>
						<p>{result.preview}</p>
					</button>
				{/each}
			</div>
		{/if}
	</section>
</section>

<style>
	.query-page {
		display: grid;
		gap: 0.9rem;
	}
	.back-link {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		color: var(--primary);
		font-weight: 700;
		font-size: 0.92rem;
	}
	.query-card {
		display: grid;
		gap: 0.8rem;
		border-radius: 1.2rem;
		padding: 1rem;
	}
	h1,
	h2 {
		margin: 0;
		font-family: 'Plus Jakarta Sans', sans-serif;
	}
	.card-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}
	.align-start {
		align-items: flex-start;
	}
	.query-helper {
		margin: 0.25rem 0 0;
		color: var(--text-muted);
		font-size: 0.86rem;
	}
	.status-pill {
		padding: 0.4rem 0.8rem;
		border-radius: 999px;
		background: var(--surface-container);
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--text);
	}
	.query-row {
		display: flex;
		gap: 0.6rem;
	}
	.query-row input {
		flex: 1;
		min-width: 0;
		border-radius: 999px;
		border: 1px solid rgba(172, 179, 182, 0.4);
		padding: 0.8rem 1rem;
		background: var(--surface);
	}
	.search-button {
		white-space: nowrap;
		padding: 0.8rem 1rem;
		border-radius: 999px;
		background: var(--surface-high);
		font-weight: 700;
	}
	.search-button:disabled {
		opacity: 0.58;
		cursor: not-allowed;
	}
	.query-error {
		margin: 0;
		color: #c0392b;
		font-size: 0.85rem;
	}
	.query-results {
		display: grid;
		gap: 0.55rem;
	}
	.answer-card {
		border: 1px solid rgba(22, 107, 93, 0.2);
		border-radius: 1rem;
		padding: 0.85rem 0.95rem;
		background: rgba(164, 241, 223, 0.2);
	}
	.answer-text {
		margin: 0.45rem 0 0;
		color: var(--text);
		line-height: 1.5;
	}
	.query-result-item {
		text-align: left;
		border: 1px solid rgba(172, 179, 182, 0.25);
		border-radius: 1rem;
		padding: 0.8rem 0.9rem;
		background: rgba(255, 255, 255, 0.72);
	}
	.query-result-item p {
		margin: 0.25rem 0 0;
		color: var(--text-muted);
	}
	.query-source {
		font-size: 0.8rem;
		text-transform: capitalize;
	}
	.time-label {
		font-size: 0.76rem;
		font-weight: 600;
		color: var(--text-muted);
	}
	.glass-panel {
		background: rgba(255, 255, 255, 0.72);
		backdrop-filter: blur(16px);
	}
</style>
