import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { mensajeDeError } from '../../core/auth.interceptor';

@Component({
  selector: 'fp-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private auth = inject(AuthService);

  cargando = false;
  error = '';

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
    remember: [true],
  });

  onSubmit(): void {
    if (this.form.invalid || this.cargando) return;
    this.cargando = true;
    this.error = '';

    const { email, password } = this.form.getRawValue();
    this.auth.login(email, password).subscribe({
      next: (r) => this.router.navigateByUrl(r.usuario.rol === 'admin' ? '/admin' : '/dashboard'),
      error: (e) => {
        this.error = mensajeDeError(e, 'No se pudo iniciar sesión');
        this.cargando = false;
      },
    });
  }
}
