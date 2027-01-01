import { getAdminSession } from "@/lib/auth";
import { adminOwnedWhere } from "@/lib/admin-scope";
import { readFlowPhoto } from "@/lib/flow-photos";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdminSession();
  if (!admin) return new Response(null, { status: 401 });
  if (admin.status !== "approved" || (admin.role !== "super_admin" && !admin.onboardingCompletedAt)) {
    return new Response(null, { status: 403 });
  }

  const { id } = await params;
  const photo = await prisma.flowPhoto.findFirst({
    where: { id, goal: { project: adminOwnedWhere(admin) } },
    select: { r2Key: true, thumbnailR2Key: true, encryptionKey: true },
  });
  if (!photo) return new Response(null, { status: 404 });

  const thumb = new URL(request.url).searchParams.get("size") === "thumb";
  const data = await readFlowPhoto(thumb ? photo.thumbnailR2Key : photo.r2Key, photo.encryptionKey).catch(() => null);
  if (!data) return new Response(null, { status: 503 });
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
