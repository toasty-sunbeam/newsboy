// Take a page back out of the satchel
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { prisma } from '$lib/server/db';

/**
 * DELETE /api/saved/[id]
 * Removes a saved page. Fine to call for one that's already gone.
 */
export const DELETE: RequestHandler = async ({ params }) => {
	try {
		await prisma.savedPage.deleteMany({ where: { id: params.id } });
		return json({ success: true });
	} catch (error) {
		console.error('Error removing saved page:', error);
		return json({ error: 'Failed to remove saved page' }, { status: 500 });
	}
};
