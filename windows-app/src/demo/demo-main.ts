import { installDemoBackend } from './demo-backend.js';

installDemoBackend();
document.documentElement.dataset['demo'] = 'true';
// The app must load after the mock backend is installed. A promise chain
// (not top-level await) keeps this entry usable in the single-file build.
void import('../main.js');
