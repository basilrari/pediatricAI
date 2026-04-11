<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';

	import { edgeAiState, GEMMA_MODEL_REPOSITORY } from '$lib';
	import { appActions, appState, formatBytes } from '$lib/features/demo/app-state';

	const hasDownloadedModel = $derived(Boolean($appState.downloadedModel));
	const showLoadAction = $derived(hasDownloadedModel || $appState.startupStage === 'downloaded');

	$effect(() => {
		if ($appState.startupStage === 'ready') {
			void goto('/home');
		}
	});

	onMount(() => {
		void appActions.initializeStartupState();
	});
</script>

<div class="screen-shell">
	<main class="startup-screen">
		<section class="startup-hero">
			<div class="avatar-halo"></div>
			<div class="avatar-shell">
				<img src={$appState.patientProfile.avatarUrl} alt={$appState.patientProfile.name} />
			</div>
			<div class="hero-copy">
				<span class="eyebrow">Welcome back</span>
				<h1>Hi, {$appState.patientProfile.name}!</h1>
				<p>{$appState.patientProfile.greeting}</p>
			</div>
		</section>

		<section class="startup-card">
			<div class="card-row">
				<div>
					<span class="section-label">Model setup</span>
					<h2>Gemma edge runtime</h2>
				</div>
				<span class="status-pill"
					>{$appState.downloadProgress > 0 ? $appState.downloadProgress.toFixed(1) : 0}%</span
				>
			</div>

			<p class="muted">
				Download the LiteRT model first, then load Gemma + MiniLM locally before opening the
				pediatric landing screen.
			</p>

			<div class="progress-track" aria-label="Model download progress">
				<div class="progress-fill" style={`width: ${$appState.downloadProgress}%`}></div>
			</div>

			<div class="progress-meta">
				<span class="contained-text">{GEMMA_MODEL_REPOSITORY}</span>
				<span
					>{formatBytes($appState.modelBytes)} / {formatBytes(
						$appState.modelTotalBytes || $appState.modelBytes
					)}</span
				>
			</div>

			<div class="startup-actions">
				{#if !$appState.startupChecked}
					<button type="button" class="secondary-button" disabled>Checking model files...</button>
				{:else if showLoadAction}
					<button
						type="button"
						class="secondary-button"
						onclick={() => void appActions.loadModel()}
						disabled={$appState.startupStage === 'loading'}
					>
						{$appState.startupStage === 'loading' ? 'Loading models...' : 'Load model'}
					</button>
				{:else}
					<button
						type="button"
						class="primary-button"
						onclick={() => void appActions.downloadModel()}
						disabled={$appState.startupStage === 'downloading' || $appState.startupStage === 'loading'}
					>
						{$appState.startupStage === 'downloading' ? 'Downloading model...' : 'Download model'}
					</button>
				{/if}
			</div>

			<div class="startup-details">
				<div class="detail-card">
					<span class="material-symbols-outlined icon-fill">deployed_code</span>
					<div>
						<strong>Bridge state</strong>
						<p class="contained-text">{$edgeAiState.summary}</p>
					</div>
				</div>
				{#if $appState.miniLmDebug.enabled}
					<div class="detail-card">
						<span class="material-symbols-outlined icon-fill">bug_report</span>
						<div>
							<strong>MiniLM debug</strong>
							<p class="contained-text">
								Status: {$appState.miniLmDebug.status} • Running: {$appState.miniLmDebug.running
									? 'yes'
									: 'no'} • Ready: {$appState.miniLmDebug.ready ? 'yes' : 'no'}
							</p>
							<p class="contained-text">{$appState.miniLmDebug.lastEvent}</p>
							{#if $appState.miniLmDebug.lastSuccessAt}
								<p class="contained-text">Last success: {$appState.miniLmDebug.lastSuccessAt}</p>
							{/if}
							{#if $appState.miniLmDebug.lastError}
								<p class="contained-text">Last error: {$appState.miniLmDebug.lastError}</p>
							{/if}
						</div>
					</div>
				{/if}
			</div>
		</section>

		{#if $appState.toastVisible}
			<div class="toast">{$appState.toastMessage}</div>
		{/if}
	</main>
</div>

<style>
	.screen-shell {
		min-height: 100vh;
		padding: 0 1rem 2rem;
		display: flex;
		justify-content: center;
	}

	.startup-screen {
		width: min(100%, 34rem);
		min-height: 100vh;
		border-radius: 2rem;
		background: rgba(248, 250, 251, 0.72);
		backdrop-filter: blur(18px);
		box-shadow: 0 24px 60px rgba(22, 107, 93, 0.08);
		border: 1px solid rgba(255, 255, 255, 0.8);
		overflow: hidden;
		padding: 4rem 1.5rem 2rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2rem;
		text-align: center;
	}

	.startup-hero {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		max-width: 24rem;
	}

	.avatar-halo {
		position: absolute;
		inset: 0 auto auto 50%;
		width: 16rem;
		height: 16rem;
		transform: translateX(-50%);
		background: rgba(177, 218, 243, 0.4);
		filter: blur(40px);
		border-radius: 999px;
	}

	.avatar-shell {
		position: relative;
		width: 13.5rem;
		height: 13.5rem;
		border-radius: 999px;
		overflow: hidden;
		background: rgba(255, 255, 255, 0.55);
		border: 1px solid rgba(255, 255, 255, 0.8);
		box-shadow: 0 14px 30px rgba(22, 107, 93, 0.08);
	}

	.avatar-shell img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.hero-copy {
		margin-top: 1.5rem;
	}

	.eyebrow,
	.section-label {
		display: inline-block;
		font-family: 'Plus Jakarta Sans', sans-serif;
		text-transform: uppercase;
		letter-spacing: 0.18em;
		font-size: 0.72rem;
		font-weight: 800;
		color: var(--text-muted);
	}

	h1,
	h2 {
		margin: 0;
		font-family: 'Plus Jakarta Sans', sans-serif;
		color: var(--primary);
	}

	.hero-copy h1 {
		font-size: clamp(3rem, 8vw, 4rem);
		line-height: 0.95;
		margin-top: 0.4rem;
	}

	p {
		margin: 0;
		color: var(--text-muted);
		line-height: 1.6;
	}

	.startup-card {
		width: 100%;
		text-align: left;
		background: rgba(255, 255, 255, 0.7);
		border-radius: 1.5rem;
		padding: 1.25rem;
		border: 1px solid rgba(172, 179, 182, 0.24);
		box-shadow: 0 12px 24px rgba(22, 107, 93, 0.04);
	}

	.card-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}

	.status-pill {
		padding: 0.45rem 0.85rem;
		border-radius: 999px;
		background: var(--surface-container);
		font-size: 0.82rem;
		font-weight: 700;
		color: var(--text);
		white-space: nowrap;
	}

	.muted {
		color: var(--text-muted);
	}

	.progress-track {
		height: 0.8rem;
		margin-top: 1rem;
		background: var(--surface-container);
		border-radius: 999px;
		overflow: hidden;
	}

	.progress-fill {
		height: 100%;
		background: linear-gradient(90deg, var(--primary) 0%, var(--primary-fixed-dim) 100%);
		border-radius: inherit;
		transition: width 0.2s ease;
	}

	.progress-meta {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.75rem;
		margin-top: 0.85rem;
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.startup-actions {
		display: flex;
		gap: 0.75rem;
		margin-top: 1.2rem;
	}

	.primary-button,
	.secondary-button {
		flex: 1;
		border-radius: 999px;
		padding: 1rem 1.2rem;
		font-weight: 700;
		cursor: pointer;
	}

	.primary-button {
		background: linear-gradient(135deg, var(--primary) 0%, var(--primary-dim) 100%);
		color: #ffffff;
	}

	.secondary-button {
		background: var(--surface-high);
		color: var(--text);
	}

	.primary-button:disabled,
	.secondary-button:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.startup-details {
		display: grid;
		gap: 0.8rem;
		margin-top: 1.1rem;
	}

	.detail-card {
		display: flex;
		gap: 0.85rem;
		padding: 0.95rem;
		border-radius: 1.1rem;
		background: var(--surface-low);
	}

	.detail-card span {
		color: var(--primary);
	}

	.contained-text {
		overflow-wrap: anywhere;
		word-break: break-word;
	}

	.toast {
		position: fixed;
		left: 50%;
		bottom: 1.6rem;
		transform: translateX(-50%);
		width: min(90vw, 24rem);
		padding: 0.9rem 1rem;
		border-radius: 999px;
		background: rgba(11, 15, 16, 0.88);
		color: white;
		text-align: center;
		box-shadow: 0 14px 30px rgba(11, 15, 16, 0.24);
	}
</style>
