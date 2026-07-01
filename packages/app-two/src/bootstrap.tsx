// Standalone bootstrap: renders App at #root so app-two can run independently
// at http://localhost:3002 for manual checks.
// Uses React 17 ReactDOM.render (NOT createRoot).
import React from 'react';
import ReactDOM from 'react-dom';
import App from './App';

const rootEl = document.getElementById('root');
ReactDOM.render(<App />, rootEl);
