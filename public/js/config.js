const isLocal = window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost";

window.API_BASE_URL = isLocal
    ? `${window.location.origin}/api`
    : "https://praroz.onrender.com/api";

window.CLOUDINARY_CLOUD_NAME = "dbdtvd1qj"; 
window.CLOUDINARY_UPLOAD_PRESET = "PraRoz images"; 

// Global image error handler for CSP compliance
// Replaces inline onerror attributes with a single listener
document.addEventListener("DOMContentLoaded", () => {
    document.addEventListener("error", (e) => {
        const target = e.target;
        if (target.tagName === "IMG" && target.dataset.fallback !== undefined) {
            target.src = "/images/foodways-fallback.svg";
            target.removeAttribute("data-fallback");
        }
    }, true);
});
