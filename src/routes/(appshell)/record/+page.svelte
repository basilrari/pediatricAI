<script lang="ts">
	import { goto } from '$app/navigation';
	import { appActions, appState } from '$lib/features/demo/app-state';
	import { capturePresets } from '$lib/features/demo/domain';
</script>

<section class="section-stack">
	<div class="section-header">
		<div>
			<span class="section-label">Capture</span>
			<h1>Add a Recording or Photo</h1>
			<p class="muted">Use real microphone and camera with live editable note.</p>
		</div>
	</div>

	<div class="capture-grid">
		<button type="button" class="capture-card voice-card" onclick={() => void appActions.startOrStopVoiceCapture()}>
			<div class="capture-icon primary-tone">
				<span class="material-symbols-outlined icon-fill">mic</span>
			</div>
			<div class="wave-bars" aria-hidden="true">
				{#each [18, 28, 40, 32, 40, 28, 18] as height, index (`voice-${index}`)}
					<div style={`height: ${height}px`}></div>
				{/each}
			</div>
			<strong>{$appState.isCapturing ? 'Stop Listening' : 'Voice Note'}</strong>
		</button>

		<button type="button" class="capture-card photo-card" onclick={() => void appActions.capturePhotoSummary()}>
			<div class="capture-icon secondary-tone">
				<span class="material-symbols-outlined icon-fill">photo_camera</span>
			</div>
			<strong>Capture Visual</strong>
		</button>
	</div>

	<div class="preset-row">
		{#each capturePresets as preset (preset.id)}
			<button type="button" class="chip-button" onclick={() => void appActions.choosePreset(preset.id)}>
				{preset.label}
			</button>
		{/each}
	</div>

	<section class="transcript-card">
		<div class="card-row">
			<div class="transcript-label">
				<span class="material-symbols-outlined">text_fields</span>
				<span>Visit note</span>
			</div>
			<span class="status-pill">{$appState.isCapturing ? 'Listening' : 'Draft'}</span>
		</div>
		<textarea
			value={$appState.transcriptionText}
			oninput={(event) => appActions.updateTranscription((event.target as HTMLTextAreaElement).value)}
		></textarea>
	</section>

	{#if $appState.recordedAudioUrl || $appState.capturedPhotoUrl}
		<section class="media-preview-card">
			<div class="card-row">
				<h2 class="section-title">Captured media</h2>
				<span class="status-pill">{$appState.inputMode === 'voice' ? 'Audio' : 'Photo'}</span>
			</div>

			{#if $appState.recordedAudioUrl}
				<audio controls src={$appState.recordedAudioUrl}></audio>
			{/if}

			{#if $appState.capturedPhotoUrl}
				<img class="photo-preview" src={$appState.capturedPhotoUrl} alt="Captured preview" />
			{/if}
		</section>
	{/if}

	<div class="action-row">
		<button type="button" class="secondary-button flex-button" onclick={() => void appActions.cancelCapture()}>
			<span class="material-symbols-outlined">close</span>
			Cancel
		</button>
		<button
			type="button"
			class="primary-button flex-button save-button"
			disabled={$appState.isSavingCapture}
			onclick={async () => {
				if ($appState.isSavingCapture) return;
				const reportId = await appActions.saveCapture();
				if (!reportId) return;
				await goto(`/reports/${encodeURIComponent(reportId)}`);
			}}
		>
			<span class="material-symbols-outlined icon-fill">check_circle</span>
			{$appState.isSavingCapture ? 'Saving...' : 'Save and structure data'}
		</button>
	</div>
</section>

<style>
	.section-stack {
		display: flex;
		flex-direction: column;
		gap: 1.2rem;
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
	h1,
	h2,
	strong {
		margin: 0;
		font-family: 'Plus Jakarta Sans', sans-serif;
	}
	.muted {
		color: var(--text-muted);
	}
	.capture-grid {
		display: grid;
		grid-template-columns: 1.5fr 1fr;
		gap: 0.9rem;
	}
	.capture-card {
		padding: 1.5rem;
		border-radius: 1.6rem;
		background: rgba(255, 255, 255, 0.72);
		border: 1px solid rgba(172, 179, 182, 0.2);
		text-align: center;
	}
	.voice-card {
		position: relative;
		overflow: hidden;
	}
	.voice-card::before {
		content: '';
		position: absolute;
		inset: 10% auto auto 10%;
		width: 12rem;
		height: 12rem;
		background: rgba(164, 241, 223, 0.45);
		filter: blur(35px);
		border-radius: 999px;
	}
	.capture-icon {
		position: relative;
		z-index: 1;
		width: 5.6rem;
		height: 5.6rem;
		margin: 0 auto 1rem;
		border-radius: 999px;
		color: #fff;
		display: grid;
		place-items: center;
	}
	.primary-tone {
		background: linear-gradient(135deg, var(--primary) 0%, var(--primary-dim) 100%);
	}
	.secondary-tone {
		background: linear-gradient(135deg, var(--secondary) 0%, #2f586d 100%);
	}
	.wave-bars {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: flex-end;
		gap: 0.3rem;
		height: 2.8rem;
		max-width: 8.5rem;
		margin: 0 auto 0.8rem;
		color: var(--primary);
	}
	.wave-bars div {
		flex: 1;
		border-radius: 999px 999px 0 0;
		background: currentColor;
		opacity: 0.75;
	}
	.preset-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.55rem;
	}
	.chip-button {
		padding: 0.65rem 0.95rem;
		border-radius: 999px;
		background: var(--surface);
		color: var(--text-muted);
		font-weight: 600;
	}
	.transcript-card,
	.media-preview-card {
		background: rgba(255, 255, 255, 0.7);
		border-radius: 1.5rem;
		padding: 1.2rem;
		border: 1px solid rgba(172, 179, 182, 0.24);
		box-shadow: 0 12px 24px rgba(22, 107, 93, 0.04);
	}
	.transcript-card textarea {
		width: 100%;
		min-height: 9rem;
		margin-top: 1rem;
		padding: 1rem;
		border: none;
		border-radius: 1rem;
		background: var(--surface-low);
		color: var(--text);
		resize: vertical;
	}
	.card-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}
	.transcript-label {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.82rem;
		font-weight: 800;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--text-muted);
		font-family: 'Plus Jakarta Sans', sans-serif;
	}
	.status-pill {
		padding: 0.45rem 0.85rem;
		border-radius: 999px;
		background: var(--surface-container);
		font-size: 0.82rem;
		font-weight: 700;
		color: var(--text);
	}
	.media-preview-card audio {
		width: 100%;
		margin-top: 1rem;
	}
	.photo-preview {
		width: 100%;
		margin-top: 1rem;
		border-radius: 1.1rem;
		object-fit: cover;
		max-height: 18rem;
		border: 1px solid rgba(172, 179, 182, 0.28);
	}
	.action-row {
		display: flex;
		gap: 0.75rem;
	}
	.primary-button,
	.secondary-button {
		border-radius: 999px;
		padding: 1rem 1.2rem;
		font-weight: 700;
		cursor: pointer;
	}
	.primary-button {
		background: linear-gradient(135deg, var(--primary) 0%, var(--primary-dim) 100%);
		color: #fff;
	}
	.primary-button:disabled {
		opacity: 0.72;
		cursor: not-allowed;
	}
	.secondary-button {
		background: var(--surface-high);
		color: var(--text);
	}
	.flex-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.55rem;
	}
	.save-button {
		flex: 1.4;
	}
</style>
