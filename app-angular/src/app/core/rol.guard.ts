import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/** Solo el administrador de Gymred entra a /admin. Los dueños regresan a su Resumen. */
export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.usuario$.value?.rol === 'admin' ? true : inject(Router).createUrlTree(['/dashboard']);
};

/** Las pantallas del gimnasio son de los dueños. El admin va a su propia sección. */
export const duenoGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.usuario$.value?.rol === 'admin' ? inject(Router).createUrlTree(['/admin']) : true;
};
