/** Downloads and unpacks a gzipped file */
export async function fetchAsset(url: string): Promise<Uint8Array> {
	const response = await fetch(url);
	if (!response.ok || !response.body) {
		throw new Error(`Failed to load ${url}: ${response.status}`);
	}
	const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}
