// Async boundary required for eager singleton shared modules (React 17) to
// initialise correctly under Module Federation before any app code runs.
import('./bootstrap');
