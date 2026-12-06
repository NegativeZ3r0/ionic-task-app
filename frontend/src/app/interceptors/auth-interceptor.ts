// auth.interceptor.ts
import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { environment } from '../../environments/environment';
import { AuthService } from '../services/auth';

const PUBLIC_AUTH_PATHS = ['/api/auth/login', '/api/auth/register'];

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const isApiRequest = req.url.startsWith(environment.apiUrl);
  const isPublicAuthRequest = PUBLIC_AUTH_PATHS.some((path) =>
    req.url.startsWith(`${environment.apiUrl}${path}`)
  );

  let outgoingReq = req;
  if (isApiRequest && !isPublicAuthRequest) {
    const token = authService.getToken();
    if (token) {
      outgoingReq = req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
        },
      });
    }
  }

  return next(outgoingReq).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        isApiRequest &&
        !isPublicAuthRequest
      ) {
        authService.clearSession();
        const currentUrl = router.url;
        if (!currentUrl.startsWith('/login')) {
          void router.navigate(['/login'], {
            queryParams: { returnUrl: currentUrl, reason: 'session-expired' },
            replaceUrl: true,
          });
        }
      }
      return throwError(() => error);
    })
  );
};
