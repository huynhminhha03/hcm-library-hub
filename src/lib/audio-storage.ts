import { supabase } from "@/integrations/supabase/client";
import { generateUUID } from "@/lib/utils";

const AUDIO_BUCKET = "phat-thanh-audio";
const SIGNED_URL_EXPIRY_SECONDS = 60 * 60 * 12;

function sanitizeFileName(name: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || "audio.mp3";
}

export async function uploadBroadcastAudioToSupabase(file: File): Promise<{
  storage_path: string;
  file_url: string;
  file_name: string;
}> {
  const id = generateUUID();
  const storagePath = `audio/${id}-${sanitizeFileName(file.name)}`;

  const { error } = await supabase.storage.from(AUDIO_BUCKET).upload(storagePath, file, {
    contentType: file.type || "audio/mpeg",
    upsert: false,
  });

  if (error) {
    throw new Error(`Upload file âm thanh lên Supabase thất bại: ${error.message}`);
  }

  const { data: signedData } = await supabase.storage
    .from(AUDIO_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_EXPIRY_SECONDS);

  return {
    storage_path: storagePath,
    file_url: signedData?.signedUrl || storagePath,
    file_name: file.name,
  };
}

export async function resolveBroadcastAudioUrl(
  storagePath: string | null | undefined,
  fallbackUrl: string,
): Promise<string> {
  if (!storagePath) return fallbackUrl;
  const { data, error } = await supabase.storage
    .from(AUDIO_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_EXPIRY_SECONDS);
  if (error || !data?.signedUrl) return fallbackUrl;
  return data.signedUrl;
}

export async function deleteBroadcastAudioFromSupabase(
  storagePath: string | null | undefined,
): Promise<void> {
  if (!storagePath) return;
  await supabase.storage
    .from(AUDIO_BUCKET)
    .remove([storagePath])
    .catch(() => {});
}
