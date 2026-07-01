// Async boundary required by Module Federation: importing bootstrap lazily
// lets the federation runtime negotiate shared modules (React 17, singleton +
// eager) before any application code runs. Keep this file to this one line.
import('./bootstrap');

export {};
