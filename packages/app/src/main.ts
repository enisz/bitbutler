import { bootstrapApplication } from '@angular/platform-browser';
import { AllCommunityModule, ModuleRegistry } from 'ag-grid-community';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { initRendererLogger } from './app/renderer-logger';
import { installBridge } from './platform/install-bridge';

ModuleRegistry.registerModules([AllCommunityModule]);

installBridge()
  .then(() => {
    // The logger writes through window.bitbutler, so it can only start once that is there.
    initRendererLogger();
    return bootstrapApplication(App, appConfig);
  })
  .catch((err) => console.error(err));
