// login.page.ts
import { HttpErrorResponse } from '@angular/common/http';
import { Component, type OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonLabel,
  IonSegment,
  IonSegmentButton,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { eyeOffOutline, eyeOutline, lockClosedOutline } from 'ionicons/icons';

import { AuthService } from '../../services/auth';

type AuthMode = 'login' | 'register';

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  standalone: true,
  imports: [
    ReactiveFormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonInput,
    IonButton,
    IonIcon,
    IonSpinner,
  ],
})
export class LoginPage implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly authService = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  mode = signal<AuthMode>('login');
  isSubmitting = signal<boolean>(false);
  showPassword = signal<boolean>(false);
  errorMessage = signal<string | null>(null);
  infoMessage = signal<string | null>(null);

  private returnUrl = '/home';

  form = this.fb.group({
    name: [''],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  constructor() {
    addIcons({ lockClosedOutline, eyeOutline, eyeOffOutline });
  }

  ngOnInit(): void {
    const rawReturnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    if (rawReturnUrl && rawReturnUrl.startsWith('/') && !rawReturnUrl.startsWith('//')) {
      this.returnUrl = rawReturnUrl;
    }

    const reason = this.route.snapshot.queryParamMap.get('reason');
    if (reason === 'session-expired') {
      this.infoMessage.set('Your session has expired. Please sign in again.');
    }
  }

  onModeChange(event: CustomEvent): void {
    const nextMode = event.detail.value as AuthMode | undefined;
    if (!nextMode || nextMode === this.mode()) {
      return;
    }

    this.mode.set(nextMode);
    this.errorMessage.set(null);

    const nameControl = this.form.controls.name;
    if (nextMode === 'register') {
      nameControl.setValidators([Validators.required, Validators.minLength(2)]);
    } else {
      nameControl.clearValidators();
      nameControl.setValue('');
    }
    nameControl.updateValueAndValidity();
  }

  togglePasswordVisibility(): void {
    this.showPassword.update((visible) => !visible);
  }

  onSubmit(): void {
    if (this.form.invalid || this.isSubmitting()) {
      this.form.markAllAsTouched();
      return;
    }

    this.errorMessage.set(null);
    this.infoMessage.set(null);
    this.isSubmitting.set(true);

    const { name, email, password } = this.form.getRawValue();
    const request$ =
      this.mode() === 'register'
        ? this.authService.register({ name: name.trim(), email: email.trim(), password })
        : this.authService.login({ email: email.trim(), password });

    request$.subscribe({
      next: () => {
        this.isSubmitting.set(false);
        void this.router.navigateByUrl(this.returnUrl, { replaceUrl: true });
      },
      error: (err: unknown) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(this.extractErrorMessage(err));
      },
    });
  }

  private extractErrorMessage(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      const serverMessage = (err.error as { message?: string } | null)?.message;
      if (serverMessage) {
        return serverMessage;
      }
      if (err.status === 0) {
        return 'Unable to reach the server. Check that the backend is running.';
      }
    }
    return 'Authentication failed. Please check your credentials and try again.';
  }
}
