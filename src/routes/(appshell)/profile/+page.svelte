<script lang="ts">
	import { appActions, appState } from '$lib/features/demo/app-state';
</script>

<section class="section-stack">
	<div class="section-header">
		<div>
			<span class="section-label">Health passport</span>
			<h1>{$appState.patientProfile.name}'s Profile</h1>
		</div>
	</div>

	<article class="passport-card">
		<div class="card-row align-start">
			<div>
				<p class="mini-label">Full name</p>
				<h3>{$appState.patientProfile.fullName}</h3>
			</div>
			<span class="status-pill">{$appState.patientProfile.bloodType}</span>
		</div>

		<div class="split-details">
			<div>
				<p class="mini-label">Date of birth</p>
				<strong>{$appState.patientProfile.dob}</strong>
			</div>
			<div>
				<p class="mini-label">Age</p>
				<strong>{$appState.patientProfile.ageLabel}</strong>
			</div>
		</div>
	</article>

	<article class="alert-card">
		<div class="alert-icon">
			<span class="material-symbols-outlined icon-fill">warning</span>
		</div>
		<div>
			<h3>Allergic Status</h3>
			<p>{$appState.patientProfile.allergies.join(' • ')}</p>
		</div>
	</article>

	<section class="notes-card">
		<div class="card-row">
			<div>
				<span class="section-label">Developmental care</span>
				<h3>Milestone pathway</h3>
			</div>
		</div>
		<textarea
			value={$appState.developmentNotes}
			oninput={(event) =>
				appActions.updateDevelopmentNotes((event.target as HTMLTextAreaElement).value)}
		></textarea>
	</section>

	<button type="button" class="share-card" onclick={() => void appActions.sharePassport()}>
		<div>
			<h3>Share Health Passport</h3>
			<p>Open the native share sheet with the latest profile and pediatric summary.</p>
		</div>
		<span class="material-symbols-outlined">{$appState.isSharing ? 'hourglass_top' : 'ios_share'}</span>
	</button>
</section>

<style>
	.section-stack {
		display: flex;
		flex-direction: column;
		gap: 1.2rem;
	}
	.section-label,
	.mini-label {
		display: inline-block;
		font-family: 'Plus Jakarta Sans', sans-serif;
		text-transform: uppercase;
		letter-spacing: 0.18em;
		font-size: 0.72rem;
		font-weight: 800;
		color: var(--text-muted);
	}
	h1,
	h3 {
		margin: 0;
		font-family: 'Plus Jakarta Sans', sans-serif;
	}
	.passport-card,
	.notes-card {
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
	.align-start {
		align-items: flex-start;
	}
	.status-pill {
		padding: 0.45rem 0.85rem;
		border-radius: 999px;
		background: var(--surface-container);
		font-size: 0.82rem;
		font-weight: 700;
		color: var(--text);
	}
	.split-details {
		display: flex;
		gap: 2.5rem;
		margin-top: 1rem;
	}
	.alert-card {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		padding: 1rem 1.1rem;
		border-left: 4px solid var(--error);
		border-radius: 1.25rem;
		background: rgba(250, 116, 111, 0.08);
	}
	.alert-icon {
		border-radius: 999px;
		background: var(--error);
		color: #fff;
		width: 3rem;
		height: 3rem;
		display: grid;
		place-items: center;
		flex: 0 0 auto;
	}
	.alert-card h3 {
		color: var(--error);
		font-size: 1rem;
	}
	.notes-card textarea {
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
	.share-card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 1.4rem;
		border-radius: 1.6rem;
		color: #fff;
		background: linear-gradient(135deg, var(--primary) 0%, var(--primary-dim) 100%);
		box-shadow: 0 12px 24px rgba(22, 107, 93, 0.18);
		text-align: left;
	}
	.share-card h3,
	.share-card p,
	.share-card span {
		color: #fff;
	}
	.share-card span {
		font-size: 2.2rem;
	}
</style>
