import type { Routes } from '@angular/router';
import { MaterialPage } from './material-page';
import { PrimeNgPage } from './primeng-page';

export const routes: Routes = [
  { path: 'material', component: MaterialPage, title: 'Angular Material · ThemeGraft' },
  { path: 'primeng', component: PrimeNgPage, title: 'PrimeNG · ThemeGraft' },
  { path: '', pathMatch: 'full', redirectTo: 'material' },
];
