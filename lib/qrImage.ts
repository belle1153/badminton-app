import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/db";

/**
 * The PromptPay QR (a data URL in the database), read once per settings change.
 * The player cost page refreshes itself every 15 seconds; `version` is
 * AppSettings.updatedAt, so saving new settings is picked up at once.
 */
export const cachedQrImage = unstable_cache(
  async (version: string): Promise<string | null> => {
    void version; // only part of the cache key
    const s = await prisma.appSettings.findUnique({
      where: { id: "singleton" },
      select: { qrImageDataUrl: true },
    });
    return s?.qrImageDataUrl ?? null;
  },
  ["qr-image"]
);
