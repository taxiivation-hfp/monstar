import {
  HttpBackend,
  HttpErrorResponse,
  HttpEvent,
  HttpEventType,
  HttpRequest,
  HttpResponse,
  HttpXhrBackend,
} from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { answer } from './router';

const API = /^\/api\/v\d+(?=\/)/;

/** Answers /api requests in the browser and lets the site's own files through. */
@Injectable()
export class DemoBackend implements HttpBackend {
  private files = inject(HttpXhrBackend);

  handle(req: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
    const url = new URL(req.urlWithParams, location.origin);
    if (!API.test(url.pathname)) return this.files.handle(req);

    return new Observable((subscriber) => {
      subscriber.next({ type: HttpEventType.Sent });
      reply(req.method, url, req.body).then(({ status, body }) => {
        if (status < 400) {
          subscriber.next(
            new HttpResponse({ status, body, url: req.urlWithParams })
          );
          subscriber.complete();
        } else {
          subscriber.error(
            new HttpErrorResponse({
              status,
              error: body,
              url: req.urlWithParams,
            })
          );
        }
      });
    });
  }
}

/** Same answers for code that calls fetch instead of HttpClient. */
export function answerFetch() {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.origin !== location.origin || !API.test(url.pathname))
      return realFetch(input, init);

    const text = await request.text();
    const { status, body } = await reply(
      request.method,
      url,
      text ? JSON.parse(text) : null
    );
    return Response.json(body, { status });
  };
}

async function reply(method: string, url: URL, body: unknown) {
  // Long enough to see the loading states
  await new Promise((resolve) => setTimeout(resolve, 150));
  const path = decodeURIComponent(url.pathname.replace(API, ''));

  // Shows check.mjs which calls a page made
  performance.mark(`demo ${method} ${path}`);

  // For checking error states, from the console:
  // sessionStorage.setItem('demo-fail', 'GET /units/fit') fails what matches
  const failing = sessionStorage.getItem('demo-fail');
  if (failing && new RegExp(failing).test(`${method} ${path}`))
    return { status: 500, body: { message: 'Internal Server Error' } };

  const result = await answer(method, path, url.searchParams, body);
  // Through JSON, as over a network: no shared objects, and dates are text
  return {
    status: result.status,
    body: JSON.parse(JSON.stringify(result.body ?? null)),
  };
}
