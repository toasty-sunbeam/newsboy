/** Pick today's stories again after a change of tastes. Can take a little while. */
export async function repick(): Promise<{ created: number; judgedBy: 'claude' | 'words' | 'nothing' | null }> {
	const response = await fetch('/api/batch?retune=true', { method: 'POST' });
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return response.json();
}
