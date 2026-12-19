import { buildGameArchive } from "@/lib/game-archive";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  // Source files exist only where the project runs from its repository;
  // on a hosted deployment they are absent, so the route answers 404.
  try {
    const archive = await buildGameArchive();
    // buildGameArchive returns an exact-size buffer, so its backing
    // ArrayBuffer is the archive itself.
    const body = archive.buffer as ArrayBuffer;

    return new Response(body, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="nakormi-basista.zip"',
        "Content-Length": String(archive.byteLength),
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
