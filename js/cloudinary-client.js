const environment = import.meta.env || {};
const runtime = globalThis.__EIRENE_CONFIG__ || {};

const cloudName = environment.CLOUDINARY_CLOUD_NAME || environment.VITE_CLOUDINARY_CLOUD_NAME || runtime.CLOUDINARY_CLOUD_NAME || '';
const uploadPreset = environment.CLOUDINARY_UPLOAD_PRESET || environment.VITE_CLOUDINARY_UPLOAD_PRESET || runtime.CLOUDINARY_UPLOAD_PRESET || '';

export function getCloudinaryConfig() {
  return { cloudName: cloudName.trim(), uploadPreset: uploadPreset.trim() };
}

export async function uploadProfilePhoto(file) {
  const config = getCloudinaryConfig();
  if (!config.cloudName || !config.uploadPreset) {
    throw new Error('Missing CLOUDINARY_CLOUD_NAME or CLOUDINARY_UPLOAD_PRESET environment variables.');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', config.uploadPreset);
  formData.append('folder', 'eirene/profile-photos');

  const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/image/upload`, {
    method: 'POST',
    body: formData
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.secure_url) {
    throw new Error(data.error?.message || 'Cloudinary upload failed.');
  }
  return data.secure_url;
}

export function getProfilePhotoUrl(secureUrl, size = 256) {
  if (!secureUrl) return '';
  return secureUrl.replace('/image/upload/', `/image/upload/f_auto,q_auto,c_fill,g_face,w_${size},h_${size}/`);
}
