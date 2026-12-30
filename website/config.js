/* moments — website config
   Paste a Firebase web config here to enable live sync later:
   window.MOMENTS_FIREBASE_CONFIG = { apiKey: '...', authDomain: '...', projectId: '...' };
   Default (null) = local-only storage, zero setup, demo-ready. */
window.MOMENTS_FIREBASE_CONFIG = null;

/* Backend API URL for syncing moments with the FastAPI backend.
   Set to empty string '' to disable backend sync and use localStorage only. */
window.MOMENTS_BACKEND_URL = 'http://127.0.0.1:8000';
