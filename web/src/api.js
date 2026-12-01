export const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

export async function checkHealth() {
  try {
    const res = await fetch(`${API_URL}/`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// XHR instead of fetch so we get real upload progress events.
export function predictVideo(file, onUpload) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL}/predict`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onUpload(e.loaded / e.total);
    };
    xhr.upload.onload = () => onUpload(1);
    xhr.onerror = () =>
      reject(new Error("Cannot reach the backend. Is uvicorn running on " + API_URL + "?"));
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 400 || data.status !== "success") {
          reject(new Error(data.message || `Backend error ${xhr.status}`));
        } else {
          resolve(data);
        }
      } catch {
        reject(new Error(`Bad response from backend (${xhr.status})`));
      }
    };
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}
