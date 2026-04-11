function escapeHtml(input: string) {
	return input
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');
}

function formatInline(input: string) {
	return input
		.replace(/`([^`]+)`/g, '<code>$1</code>')
		.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
		.replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

export function renderMarkdownToHtml(markdown: string) {
	if (!markdown.trim()) return '';

	const escaped = escapeHtml(markdown.trim());
	const lines = escaped.split('\n');

	const html: string[] = [];
	let inList = false;

	for (const rawLine of lines) {
		const line = rawLine.trim();

		if (!line) {
			if (inList) {
				html.push('</ul>');
				inList = false;
			}
			continue;
		}

		const heading = line.match(/^(#{1,3})\s+(.*)$/);
		if (heading) {
			if (inList) {
				html.push('</ul>');
				inList = false;
			}
			const level = heading[1].length;
			html.push(`<h${level}>${formatInline(heading[2])}</h${level}>`);
			continue;
		}

		const list = line.match(/^[-*]\s+(.*)$/);
		if (list) {
			if (!inList) {
				html.push('<ul>');
				inList = true;
			}
			html.push(`<li>${formatInline(list[1])}</li>`);
			continue;
		}

		if (inList) {
			html.push('</ul>');
			inList = false;
		}

		html.push(`<p>${formatInline(line)}</p>`);
	}

	if (inList) {
		html.push('</ul>');
	}

	return html.join('');
}
