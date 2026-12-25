import { Component, EventEmitter, Output } from '@angular/core';
import { ButtonModule } from 'primeng/button';

/**
 * Stands in for the Google button in the demo build. It asks for nothing and
 * loads nothing from Google: a press signs in the made-up demo student.
 */
@Component({
  selector: 'app-auth-google-button',
  standalone: true,
  imports: [ButtonModule],
  template: `
    <p-button
      label="Demo student"
      icon="pi pi-user"
      severity="contrast"
      size="large"
      (onClick)="credentialResponse.emit('demo')"
    />
  `,
})
export class AuthGoogleButtonComponent {
  @Output() credentialResponse = new EventEmitter<string>();
  @Output() error = new EventEmitter<string>();
}
