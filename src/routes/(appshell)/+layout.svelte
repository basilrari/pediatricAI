<script lang="ts">
	import { page } from '$app/stores';

	const navItems = [
		{ href: '/home', icon: 'home', label: 'Home' },
		{ href: '/reports', icon: 'analytics', label: 'Reports' },
		{ href: '/record', icon: 'mic', label: 'Record' },
		{ href: '/profile', icon: 'person', label: 'Profile' }
	] as const;

	let { children } = $props();

	function isActive(pathname: string, href: string) {
		const normalized = pathname.endsWith('/') && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
		return normalized === href || normalized.startsWith(`${href}/`);
	}
</script>

<div class="screen-shell">
	<div class="app-frame">
		<main class="content">
			{@render children()}
		</main>
	</div>
</div>

<nav class="bottom-nav" aria-label="Primary">
	{#each navItems as item (item.href)}
		<a href={item.href} class:active-nav={isActive($page.url.pathname, item.href)}>
			<span class="material-symbols-outlined">{item.icon}</span>
			<span>{item.label}</span>
		</a>
	{/each}
</nav>

<style>
	.screen-shell {
		min-height: 100vh;
		padding: 0 1rem 0;
		display: flex;
		justify-content: center;
	}

	.app-frame {
		width: min(100%, 34rem);
		min-height: 100vh;
		border-radius: 2rem 2rem 0 0;
		background: rgba(248, 250, 251, 0.72);
		backdrop-filter: blur(18px);
		box-shadow: 0 24px 60px rgba(22, 107, 93, 0.08);
		border: 1px solid rgba(255, 255, 255, 0.8);
		overflow-x: auto;
		overflow-y: hidden;
		display: flex;
		flex-direction: column;
	}

	.content {
		flex: 1;
		margin-top: 0.9rem;
		padding: 0.35rem 1.25rem 4.8rem;
	}

	.bottom-nav {
		position: fixed;
		bottom: 0;
		left: 50%;
		transform: translateX(-50%);
		width: min(100%, 34rem);
		z-index: 9999;
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 0.5rem;
		padding: 0.8rem 1rem 1.1rem;
		background: rgba(255, 255, 255, 0.74);
		backdrop-filter: blur(18px);
		border-top: 1px solid rgba(172, 179, 182, 0.2);
	}

	.bottom-nav a {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.3rem;
		padding: 0.55rem 0.25rem;
		border-radius: 1rem;
		color: #8b9294;
		font-size: 0.78rem;
		font-weight: 600;
		transition:
			background-color 0.2s ease,
			color 0.2s ease;
	}

	.bottom-nav a.active-nav {
		color: var(--primary);
		background: rgba(164, 241, 223, 0.28);
	}

	.bottom-nav .material-symbols-outlined {
		display: block;
	}
</style>
