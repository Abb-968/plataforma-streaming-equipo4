import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { ApiService } from './api.service';
import { LoginComponent } from './login.component';
import { ProfilesComponent } from './profiles.component';
import { CatalogComponent } from './catalog.component';
import { PlayerComponent } from './player.component';
import { SubscriptionComponent } from './subscription.component';
import { AdminComponent } from './admin.component';

const authGuard: CanActivateFn = () => {
  const api = inject(ApiService);
  const router = inject(Router);
  return api.token ? true : router.createUrlTree(['/login']);
};

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { path: 'profiles', component: ProfilesComponent, canActivate: [authGuard] },
  { path: 'browse', component: CatalogComponent, canActivate: [authGuard] },
  { path: 'watch/:id', component: PlayerComponent, canActivate: [authGuard] },
  { path: 'subscription', component: SubscriptionComponent, canActivate: [authGuard] },
  { path: 'admin', component: AdminComponent, canActivate: [authGuard] },
  { path: '', redirectTo: 'browse', pathMatch: 'full' },
  { path: '**', redirectTo: 'browse' },
];