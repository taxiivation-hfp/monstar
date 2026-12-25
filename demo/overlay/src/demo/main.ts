import { HttpBackend } from '@angular/common/http';
import { mergeApplicationConfig } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { AppComponent } from '../app/app.component';
import { appConfig } from '../app/app.config';
import { answerFetch, DemoBackend } from './demo-backend';
import { addBanner } from './banner';
import './routes';
import './features.generated';

// HttpClient ends in this backend, after every interceptor of the real app
const demoConfig = mergeApplicationConfig(appConfig, {
  providers: [{ provide: HttpBackend, useClass: DemoBackend }],
});

answerFetch();

// The app writes some links from the site root, and the demo lives below it
document.addEventListener(
  'click',
  (event) => {
    const link = (event.target as Element).closest?.('a[href^="/"]');
    const base = new URL(document.baseURI).pathname;
    const href = link?.getAttribute('href');
    if (link && href && !href.startsWith(base))
      link.setAttribute('href', base + href.slice(1));
  },
  true
);

addBanner();
bootstrapApplication(AppComponent, demoConfig).catch((err) =>
  console.error(err)
);
