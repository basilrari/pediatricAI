<script lang="ts">
	import { goto } from '$app/navigation';
	import { appActions, appState, formatBytes } from '$lib/features/demo/app-state';

	let uploadInput: HTMLInputElement | null = null;
</script>

<section class="section-stack">
	<div class="section-header">
		<div>
			<span class="section-label">Growth metrics</span>
			<h1>Quick Insights</h1>
		</div>
	</div>

	<div class="metric-grid">
		{#each $appState.growthMetrics as metric (metric.id)}
			<article class={`metric-card tone-${metric.tone} glass-panel`}>
				<div class="card-row align-start">
					<div>
						<p class="metric-label">{metric.label}</p>
						<h3>
							{metric.value}
							<span>{metric.subtitle}</span>
						</h3>
					</div>
					<div class="metric-icon">
						<span class="material-symbols-outlined">{metric.icon}</span>
					</div>
				</div>
				<div class="sparkline" aria-hidden="true">
					{#each metric.trendBars as bar, index (`${metric.id}-${index}`)}
						<div style={`height: ${bar}%`}></div>
					{/each}
				</div>
			</article>
		{/each}
	</div>

	<div class="card-row">
		<h2 class="section-title">Recent Reports</h2>
		<button type="button" class="text-button" onclick={() => void goto('/reports/search')}>
			Ask reports
		</button>
	</div>

	<div class="report-list">
		{#each $appState.reports as report (report.id)}
			<button
				type="button"
				class="report-item glass-panel"
				onclick={() => {
					appActions.openReport(report.id);
					void goto(`/reports/${encodeURIComponent(report.id)}`);
				}}
				aria-pressed={$appState.selectedReportId === report.id}
			>
				<div class={`report-icon tone-${report.tone}`}>
					<span class="material-symbols-outlined icon-fill">{report.icon}</span>
				</div>
				<div class="report-copy">
					<div class="card-row align-start">
						<h3>{report.title}</h3>
						<span class="time-label">{report.timeLabel}</span>
					</div>
					<p>{report.subtitle}</p>
				</div>
				<span class="material-symbols-outlined chevron">chevron_right</span>
			</button>
		{/each}

		<button type="button" class="upload-card" onclick={() => void appActions.uploadExternalReport(uploadInput)}>
			<span class="material-symbols-outlined">cloud_upload</span>
			<div>
				<h3>Upload external report</h3>
				<p>Add PDF or image reports from other clinics.</p>
			</div>
		</button>
	</div>

	{#if $appState.uploadedFiles.length}
		<div class="uploaded-stack">
			<h3 class="section-title">Uploaded Files</h3>
			{#each $appState.uploadedFiles as file (file.id)}
				<div class="uploaded-file">
					<div>
						<h3>{file.name}</h3>
						<p>{formatBytes(file.size)} • {file.type || 'Unknown type'}</p>
					</div>
					<span class="material-symbols-outlined">description</span>
				</div>
			{/each}
		</div>
	{/if}

	<input bind:this={uploadInput} type="file" accept="image/*,.pdf,.txt,.doc,.docx" multiple hidden />
</section>

<style>
	.section-stack {
		display: flex;
		flex-direction: column;
		gap: 1.2rem;
	}
	.section-header h1,
	.section-title,
	h3 {
		margin: 0;
		font-family: 'Plus Jakarta Sans', sans-serif;
	}
	.section-label {
		display: inline-block;
		font-family: 'Plus Jakarta Sans', sans-serif;
		text-transform: uppercase;
		letter-spacing: 0.18em;
		font-size: 0.72rem;
		font-weight: 800;
		color: var(--text-muted);
	}
	.section-header h1 {
		font-size: 2.2rem;
		letter-spacing: -0.02em;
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
	.metric-grid {
		display: grid;
		grid-template-columns: 1fr;
		gap: 0.9rem;
	}
	.metric-card {
		border-radius: 1.35rem;
		padding: 1.25rem;
		border: 1px solid rgba(172, 179, 182, 0.24);
		box-shadow: 0 12px 24px rgba(22, 107, 93, 0.04);
	}
	.metric-label {
		font-size: 0.92rem;
		font-weight: 600;
		color: var(--text-muted);
		margin: 0;
	}
	.metric-card h3 {
		margin-top: 0.35rem;
		font-size: 1.5rem;
		color: var(--text);
	}
	.metric-card h3 span {
		font-size: 0.9rem;
		color: var(--text-muted);
		font-weight: 500;
	}
	.metric-icon {
		width: 3rem;
		height: 3rem;
		border-radius: 1rem;
		display: grid;
		place-items: center;
	}
	.sparkline {
		display: flex;
		align-items: flex-end;
		gap: 0.35rem;
		height: 4rem;
		margin-top: 1rem;
	}
	.sparkline div {
		flex: 1;
		border-radius: 999px 999px 0 0;
		background: currentColor;
		opacity: 0.75;
	}
	.tone-primary {
		color: var(--primary);
	}
	.tone-primary.metric-card .metric-icon,
	.report-icon.tone-primary {
		background: var(--primary-container);
	}
	.tone-secondary {
		color: var(--secondary);
	}
	.tone-secondary.metric-card .metric-icon,
	.report-icon.tone-secondary {
		background: var(--secondary-container);
	}
	.tone-tertiary {
		color: var(--tertiary);
	}
	.tone-tertiary.metric-card .metric-icon,
	.report-icon.tone-tertiary {
		background: var(--tertiary-container);
	}
	.report-list,
	.uploaded-stack {
		display: grid;
		gap: 0.75rem;
	}
	.report-item {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		border-radius: 1.2rem;
		padding: 1rem;
		border: 1px solid rgba(172, 179, 182, 0.2);
		width: 100%;
		text-align: left;
		background: rgba(255, 255, 255, 0.72);
	}
	.report-item[aria-pressed='true'] {
		border-color: rgba(22, 107, 93, 0.4);
		box-shadow: 0 10px 22px rgba(22, 107, 93, 0.1);
	}
	.report-icon {
		border-radius: 999px;
		width: 3.15rem;
		height: 3.15rem;
		flex: 0 0 auto;
		display: grid;
		place-items: center;
	}
	.report-copy {
		flex: 1;
	}
	.chevron {
		color: var(--outline);
		opacity: 0.75;
	}
	.report-copy p {
		margin: 0.25rem 0 0;
		color: var(--text-muted);
	}
	.time-label {
		font-size: 0.76rem;
		font-weight: 600;
		color: var(--text-muted);
	}
	.upload-card,
	.uploaded-file {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.8rem;
		width: 100%;
		padding: 1rem;
		border-radius: 1.1rem;
		text-align: left;
	}
	.upload-card {
		border: 2px dashed rgba(172, 179, 182, 0.45);
		background: transparent;
		min-height: 6.25rem;
	}
	.uploaded-file {
		background: var(--surface-low);
	}
	.upload-card h3,
	.uploaded-file h3 {
		font-size: 0.98rem;
		color: var(--text);
	}
	.upload-card p,
	.uploaded-file p {
		margin: 0.2rem 0 0;
		color: var(--text-muted);
	}
	.text-button {
		padding: 0;
		font-size: 0.9rem;
		font-weight: 700;
		color: var(--primary);
	}
	.glass-panel {
		background: rgba(255, 255, 255, 0.72);
		backdrop-filter: blur(16px);
	}

	@media (min-width: 720px) {
		.metric-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
