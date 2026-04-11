<script lang="ts">
	import { edgeAiState } from '$lib';
	import { renderMarkdownToHtml } from '$lib/features/demo/markdown';
	import { appActions, appState } from '$lib/features/demo/app-state';
	import { homeHighlights } from '$lib/mock/previsit';

	const generatedReportHtml = $derived(renderMarkdownToHtml($appState.generatedReport));
</script>

<section class="home-screen">
	<div class="hero-orb"></div>
	<div class="hero-photo">
		<img src={appActions.patient.avatarUrl} alt={appActions.patient.name} />
	</div>
	<div class="hero-text">
		<h1>Hi, {appActions.patient.name}!</h1>
		<p class="contained-text">{$edgeAiState.summary}</p>
	</div>

	<div class="highlight-stack">
		{#each homeHighlights as highlight (highlight.id)}
			<article class="soft-card">
				<span class="section-label">{highlight.eyebrow}</span>
				<h3>{highlight.title}</h3>
				<p class="contained-text">{highlight.body}</p>
			</article>
		{/each}
	</div>

	<article class="soft-card report-generator-card">
		<div class="card-row align-start">
			<div>
				<span class="section-label">AI report demo</span>
				<h3>Generate pre-visit report</h3>
				<p>Runs on-device using the loaded Gemma LiteRT model.</p>
			</div>
			<button
				type="button"
				class="primary-button compact"
				disabled={$appState.isGeneratingReport}
				onclick={() => void appActions.generateReport()}
			>
				{$appState.isGeneratingReport ? 'Generating...' : 'Generate'}
			</button>
		</div>

		<div class="action-row">
			<button
				type="button"
				class="secondary-button"
				disabled={$appState.isGeneratingReport}
				onclick={() => void appActions.addUpdateAndGenerateReport()}
			>
				{$appState.isGeneratingReport ? 'Processing update...' : 'Add an update (save + AI response)'}
			</button>
		</div>

		{#if $appState.reportError}
			<p class="report-error contained-text">{$appState.reportError}</p>
		{/if}

		{#if $appState.generatedReport}
			<div class="report-output markdown-report contained-text">
				{@html generatedReportHtml}
			</div>
		{/if}
	</article>
</section>

<style>
	.home-screen {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 1rem;
		align-items: center;
		text-align: center;
		padding-top: 1.25rem;
	}

	.hero-orb {
		position: absolute;
		inset: 0 auto auto 50%;
		width: 18rem;
		height: 18rem;
		transform: translateX(-50%);
		background:
			radial-gradient(circle, rgba(164, 241, 223, 0.8) 0%, transparent 58%),
			radial-gradient(circle at 30% 70%, rgba(194, 232, 255, 0.8), transparent 35%);
		filter: blur(28px);
		z-index: 0;
	}

	.hero-photo {
		position: relative;
		width: 9rem;
		height: 9rem;
		border-radius: 999px;
		overflow: hidden;
		object-fit: cover;
		border: 1px solid rgba(255, 255, 255, 0.8);
		background: rgba(255, 255, 255, 0.55);
		box-shadow: 0 14px 30px rgba(22, 107, 93, 0.08);
		z-index: 1;
	}

	.hero-photo img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.hero-text,
	.highlight-stack,
	.report-generator-card {
		position: relative;
		z-index: 1;
	}

	h1,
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

	.highlight-stack {
		display: grid;
		gap: 0.9rem;
		width: 100%;
	}

	.soft-card,
	.report-generator-card {
		background: rgba(255, 255, 255, 0.7);
		border-radius: 1.5rem;
		padding: 1.25rem;
		border: 1px solid rgba(172, 179, 182, 0.24);
		box-shadow: 0 12px 24px rgba(22, 107, 93, 0.04);
		text-align: left;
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

	.primary-button,
	.secondary-button {
		border-radius: 999px;
		padding: 0.8rem 1rem;
		font-weight: 700;
		cursor: pointer;
	}

	.primary-button {
		background: linear-gradient(135deg, var(--primary) 0%, var(--primary-dim) 100%);
		color: #fff;
	}

	.primary-button.compact {
		flex: 0 0 auto;
	}

	.secondary-button {
		width: 100%;
		background: var(--surface-high);
		color: var(--text);
		margin-top: 0.7rem;
	}

	.action-row {
		margin-top: 0.25rem;
	}

	.contained-text {
		overflow-wrap: anywhere;
		word-break: break-word;
	}

	.report-output {
		background: var(--surface-low);
		padding: 1rem;
		border-radius: 1rem;
		max-height: 20rem;
		overflow: auto;
		margin-top: 0.8rem;
	}

	.report-error {
		margin-top: 0.8rem;
		padding: 0.7rem 0.9rem;
		border-radius: 0.8rem;
		background: rgba(250, 116, 111, 0.12);
		color: #7f1d1d;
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
</style>
