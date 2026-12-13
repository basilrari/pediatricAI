<script lang="ts">
	import { page } from '$app/stores';
	import { appActions, appState } from '$lib/features/demo/app-state';

	const reportId = $derived(decodeURIComponent($page.params.reportId ?? ''));
	const selectedReport = $derived($appState.reports.find((report) => report.id === reportId) ?? null);
	const reportSource = $derived(resolveReportSource(reportId, Object.keys($appState.csvTablesBySource)));
	const csvTable = $derived(reportSource ? $appState.csvTablesBySource[reportSource] ?? null : null);
	const fallbackRows = $derived($appState.reportTableById[reportId] ?? []);
	const doctorColumns = $derived(
		csvTable ? getDoctorColumns(reportSource, csvTable.columns) : []
	);
	const doctorRows = $derived(
		csvTable
			? getDoctorRows({
					table: csvTable,
					columns: doctorColumns
				})
			: []
	);

	$effect(() => {
		if (selectedReport) appActions.openReport(selectedReport.id);
	});

	function resolveReportSource(currentReportId: string, availableSources: string[]) {
		if (!currentReportId.startsWith('csv-')) return null;
		return availableSources.find((source) => currentReportId.startsWith(`csv-${source}-`)) ?? null;
	}

	function getDoctorColumns(source: string | null, columns: string[]) {
		const preferredBySource: Record<string, string[]> = {
			transcriptions: ['doctor_name', 'raw_text', 'created_at'],
			symptom_timeline: ['symptom_description', 'severity_score', 'is_emergency', 'observed_at'],
			prescriptions: ['med_name', 'dosage_frequency', 'start_date', 'end_date', 'notes', 'issued_at'],
			clinical_status: [
				'allergies',
				'special_needs_status',
				'developmental_milestones_achieved',
				'source_type',
				'recorded_at'
			]
		};

		const preferred = source ? preferredBySource[source] ?? [] : [];
		const allowed = preferred.filter((column) => columns.includes(column));
		if (allowed.length) return allowed;

		return columns.filter((column) => {
			const technical =
				column === 'child_id' ||
				column === 'embedding' ||
				column.endsWith('_id') ||
				column.endsWith('id');
			return !technical;
		});
	}

	function getDoctorRows(args: {
		table: { columns: string[]; rows: string[][] };
		columns: string[];
	}) {
		const { table, columns } = args;
		if (!columns.length) return [];

		const columnIndices = columns.map((column) => table.columns.indexOf(column)).filter((index) => index >= 0);
		return table.rows.map((row) => columnIndices.map((index) => row[index] ?? ''));
	}

	function isWideColumn(column: string) {
		return [
			'raw_text',
			'notes',
			'developmental_milestones_achieved',
			'symptom_description',
			'special_needs_status',
			'allergies',
			'dosage_frequency'
		].includes(column);
	}

</script>

<section class="detail-stack">
	<a href="/reports" class="back-link">
		<span class="material-symbols-outlined">arrow_back</span>
		Back to reports
	</a>

	{#if selectedReport}
		<article class="details-card glass-panel">
			<h2>Doctor View</h2>
			{#if csvTable && doctorColumns.length}
				<div
					class="table-scroll"
				>
					<div class="table-inner">
						<table>
							<thead>
								<tr>
									{#each doctorColumns as column (`col-${column}`)}
										<th class:wide-column={isWideColumn(column)}>{column}</th>
									{/each}
								</tr>
							</thead>
							<tbody>
								{#each doctorRows as row, rowIndex (`row-${rowIndex}`)}
									<tr>
										{#each row as value, colIndex (`${rowIndex}-${colIndex}`)}
											<td class:wide-column={isWideColumn(doctorColumns[colIndex] ?? '')}>{value}</td>
										{/each}
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</div>
			{:else if fallbackRows.length}
				<div class="table-scroll">
					<div class="table-inner">
						<table>
							<thead>
								<tr>
									<th>Field</th>
									<th class="wide-column">Value</th>
								</tr>
							</thead>
							<tbody>
								{#each fallbackRows as row, rowIndex (`fallback-${row.key}-${rowIndex}`)}
									<tr>
										<td>{row.key}</td>
										<td class="wide-column">{row.value}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</div>
			{:else}
				<p class="empty-copy">No doctor-ready table is available for this report.</p>
			{/if}

		</article>
	{:else}
		<article class="details-card glass-panel">
			<h2>Report not found</h2>
			<p class="empty-copy">
				This report is no longer available in the store. Return to recent reports and pick another item.
			</p>
		</article>
	{/if}
</section>

<style>
	.detail-stack {
		display: grid;
		gap: 0.95rem;
	}
	.back-link {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		color: var(--primary);
		font-weight: 700;
		font-size: 0.92rem;
	}
	.details-card {
		border-radius: 1.3rem;
		border: 1px solid rgba(172, 179, 182, 0.24);
		padding: 1.05rem 1rem;
	}
	h2 {
		margin: 0;
		font-family: 'Plus Jakarta Sans', sans-serif;
		color: var(--text);
	}
	h2 {
		font-size: 1rem;
		margin-bottom: 0.65rem;
	}
	.table-scroll {
		width: 100%;
		max-width: 100%;
		overflow-x: auto;
		overflow-y: auto;
		-webkit-overflow-scrolling: touch;
		overscroll-behavior: contain;
		touch-action: pan-x pan-y;
		max-height: 24rem;
		padding-bottom: 0.15rem;
	}
	.table-inner {
		width: max-content;
		min-width: 100%;
		border-radius: 0.9rem;
		border: 1px solid rgba(172, 179, 182, 0.22);
		background: rgba(255, 255, 255, 0.76);
	}
	table {
		width: max-content;
		min-width: 100%;
		border-collapse: collapse;
		font-size: 0.9rem;
	}
	th,
	td {
		padding: 0.62rem 0.72rem;
		text-align: left;
		vertical-align: top;
		border-bottom: 1px solid rgba(172, 179, 182, 0.18);
	}
	th {
		font-size: 0.78rem;
		letter-spacing: 0.02em;
		color: var(--text-muted);
		font-weight: 800;
		background: rgba(248, 250, 251, 0.9);
		white-space: nowrap;
	}
	td {
		white-space: normal;
		word-break: break-word;
		min-width: 8rem;
		max-width: 14rem;
	}
	th.wide-column,
	td.wide-column {
		min-width: 22rem;
		max-width: 22rem;
	}
	tbody tr:last-child td {
		border-bottom: 0;
	}
	.empty-copy {
		margin: 0;
		color: var(--text-muted);
	}
	.glass-panel {
		width: 80vw;
		background: rgba(255, 255, 255, 0.72);
		backdrop-filter: blur(16px);
	}
</style>
