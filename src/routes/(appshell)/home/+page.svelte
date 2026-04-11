<script lang="ts">
	import { edgeAiState } from '$lib';
	import { appState } from '$lib/features/demo/app-state';
</script>

<section class="home-screen">
	<div class="hero-orb"></div>
	<div class="hero-photo">
		<img src={$appState.patientProfile.avatarUrl} alt={$appState.patientProfile.name} />
	</div>
	<div class="hero-text">
		<h1>Hi, {$appState.patientProfile.name}!</h1>
		<p class="contained-text">{$edgeAiState.summary}</p>
	</div>

	<article class="soft-card next-visit-card">
		<span class="section-label">{$appState.nextVisitCard.eyebrow}</span>
		<h3>{$appState.nextVisitCard.title}</h3>
		<p class="contained-text">{$appState.nextVisitCard.body}</p>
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
	.next-visit-card {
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

	.soft-card {
		background: rgba(255, 255, 255, 0.7);
		border-radius: 1.5rem;
		padding: 1.25rem;
		border: 1px solid rgba(172, 179, 182, 0.24);
		box-shadow: 0 12px 24px rgba(22, 107, 93, 0.04);
		text-align: left;
		width: 100%;
	}

	.contained-text {
		overflow-wrap: anywhere;
		word-break: break-word;
	}

</style>
