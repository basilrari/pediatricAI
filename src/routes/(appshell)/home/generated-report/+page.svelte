<script lang="ts">
	import { renderMarkdownToHtml } from '$lib/features/demo/markdown';
	import { appState } from '$lib/features/demo/app-state';

	const generatedReportHtml = $derived(renderMarkdownToHtml($appState.generatedReport));
</script>

<section class="report-view">
	<a href="/home" class="back-link">
		<span class="material-symbols-outlined">arrow_back</span>
		Back to home
	</a>

	<article class="report-card glass-panel">
		<p class="eyebrow">Generated Report</p>
		<h1>Pre-Visit Summary</h1>

		{#if $appState.generatedReport}
			<div class="markdown-report">
				{@html generatedReportHtml}
			</div>
		{:else}
			<p class="empty-copy">No generated report yet. Go back and run generation first.</p>
		{/if}
	</article>

	{#if $appState.ragContextLines.length}
		<article class="context-card glass-panel">
			<h2>Retrieved Context</h2>
			<ul>
				{#each $appState.ragContextLines as line (`ctx-${line}`)}
					<li>{line}</li>
				{/each}
			</ul>
		</article>
	{/if}
</section>

<style>
	.report-view {
		display: grid;
		gap: 1rem;
	}
	.back-link {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		color: var(--primary);
		font-weight: 700;
		font-size: 0.92rem;
	}
	.report-card,
	.context-card {
		border-radius: 1.3rem;
		border: 1px solid rgba(172, 179, 182, 0.24);
		padding: 1.05rem 1rem;
	}
	.eyebrow {
		margin: 0;
		font-family: 'Plus Jakarta Sans', sans-serif;
		text-transform: uppercase;
		letter-spacing: 0.16em;
		font-size: 0.68rem;
		font-weight: 800;
		color: var(--text-muted);
	}
	h1,
	h2 {
		margin: 0.35rem 0 0;
		font-family: 'Plus Jakarta Sans', sans-serif;
		color: var(--text);
	}
	h1 {
		font-size: 1.2rem;
	}
	h2 {
		font-size: 1rem;
	}
	.empty-copy {
		margin: 0.8rem 0 0;
		color: var(--text-muted);
	}
	.markdown-report {
		margin-top: 0.8rem;
		background: rgba(255, 255, 255, 0.7);
		border: 1px solid rgba(172, 179, 182, 0.2);
		border-radius: 0.95rem;
		padding: 0.9rem;
		color: var(--text);
	}
	.context-card ul {
		margin: 0.65rem 0 0;
		padding-left: 1rem;
		color: var(--text-muted);
	}
	.context-card li + li {
		margin-top: 0.35rem;
	}
	.markdown-report :global(h1),
	.markdown-report :global(h2),
	.markdown-report :global(h3) {
		margin: 0.65rem 0 0.35rem;
		font-family: 'Plus Jakarta Sans', sans-serif;
		color: var(--primary);
	}
	.markdown-report :global(p) {
		margin: 0.35rem 0;
	}
	.markdown-report :global(ul) {
		margin: 0.4rem 0;
		padding-left: 1.1rem;
	}
	.markdown-report :global(li) {
		margin: 0.2rem 0;
	}
	.markdown-report :global(code) {
		background: rgba(172, 179, 182, 0.25);
		padding: 0.1rem 0.35rem;
		border-radius: 0.35rem;
		font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
		font-size: 0.88em;
	}
	.glass-panel {
		background: rgba(255, 255, 255, 0.72);
		backdrop-filter: blur(16px);
	}
</style>
