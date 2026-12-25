import { inbox } from '#lib/server/index.ts';

/** GET /health: the database answers, and whether there is room on the disk for more photos */
export const GET = async () => {
	const headers = { 'cache-control': 'no-store' };
	try {
		inbox().store.linkIds();
		const acceptsPhotos = await inbox().hasRoom();
		return Response.json(
			{ status: 'ok', acceptsPhotos, uptimeSeconds: Math.round(process.uptime()) },
			{ headers }
		);
	} catch (e) {
		console.error('health', e);
		return Response.json({ status: 'error' }, { status: 503, headers });
	}
};
