import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';

import { Session } from './session';

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

/** A request the backend refused, with a message that's fit to show. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details: unknown = null,
    readonly code = '',
  ) {
    super(message);
  }
}

/** Return the words to show for any error. */
export function explain(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}

/** Requests to the backend, as the signed-in person. */
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  get<T>(path: string): Promise<T> {
    return this.send<T>('GET', path);
  }

  post<T = void>(path: string, body?: unknown): Promise<T> {
    return this.send<T>('POST', path, body);
  }

  put<T = void>(path: string, body: unknown): Promise<T> {
    return this.send<T>('PUT', path, body);
  }

  delete<T = void>(path: string): Promise<T> {
    return this.send<T>('DELETE', path);
  }

  private async send<T>(method: Method, path: string, body?: unknown): Promise<T> {
    const reply = await this.request(method, path, body);
    return (reply.status === 204 ? undefined : await reply.json()) as T;
  }

  private async request(method: Method, path: string, body?: unknown): Promise<Response> {
    const token = await this.session.token();
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let reply: Response;
    try {
      reply = await fetch(`/api/v1${path}`, {
        method,
        headers,
        body: body === undefined ? null : JSON.stringify(body),
      });
    } catch {
      throw new ApiError("We can't reach the site. Check your connection and try again.", 0);
    }
    if (reply.ok) return reply;
    if (reply.status === 401) {
      await this.session.signOut();
      await this.router.navigate(['/sign-in']);
    }
    throw await problem(reply);
  }
}

async function problem(reply: Response): Promise<ApiError> {
  try {
    const { error } = (await reply.json()) as { error: { code: string; message: string; details: unknown } };
    return new ApiError(error.message, reply.status, error.details, error.code);
  } catch {
    return new ApiError('The site is having trouble. Try again in a moment.', reply.status);
  }
}
