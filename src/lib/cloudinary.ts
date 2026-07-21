const CLOUD_KEY = "phcm_cloudinary_cloud_name";
const PRESET_KEY = "phcm_cloudinary_upload_preset";

export function getCloudinaryConfig() {
  if (typeof window === "undefined") return { cloudName: "", uploadPreset: "" };
  return {
    cloudName: localStorage.getItem(CLOUD_KEY) || "",
    uploadPreset: localStorage.getItem(PRESET_KEY) || "",
  };
}

export function setCloudinaryConfig(cloudName: string, uploadPreset: string) {
  localStorage.setItem(CLOUD_KEY, cloudName);
  localStorage.setItem(PRESET_KEY, uploadPreset);
}

export async function uploadAudioToCloudinary(file: File): Promise<{
  secure_url: string;
  public_id: string;
  original_filename: string;
}> {
  const { cloudName, uploadPreset } = getCloudinaryConfig();
  if (!cloudName || !uploadPreset) {
    throw new Error("Chưa cấu hình Cloudinary. Vui lòng nhập Cloud name và Upload preset.");
  }
  const fd = new FormData();
  fd.append("file", file);
  fd.append("upload_preset", uploadPreset);
  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`,
    { method: "POST", body: fd },
  );
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Upload thất bại: ${t}`);
  }
  return res.json();
}
