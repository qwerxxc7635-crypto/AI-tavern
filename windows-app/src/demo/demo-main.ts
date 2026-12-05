import { installDemoBackend } from './demo-backend.js';

installDemoBackend();
document.documentElement.dataset['demo'] = 'true';
await import('../main.js');
