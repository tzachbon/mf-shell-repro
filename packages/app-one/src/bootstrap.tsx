// Standalone entry point so app-one is independently runnable at :3001.
// React 17 render() — NOT createRoot.
import React from 'react';
import ReactDOM from 'react-dom';
import App from './App';

const root = document.getElementById('root');
ReactDOM.render(<App />, root);
