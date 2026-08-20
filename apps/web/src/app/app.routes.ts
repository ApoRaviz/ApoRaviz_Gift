import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./builder.page').then((module) => module.BuilderPage), title: 'ApoRaviz Gift — สร้างของขวัญดิจิทัล' },
  { path: 'builder/:id', loadComponent: () => import('./builder.page').then((module) => module.BuilderPage), title: 'แก้ไขของขวัญ — ApoRaviz Gift' },
  { path: 'gifts/:slug', loadComponent: () => import('./public-gift.page').then((module) => module.PublicGiftPage), title: 'ของขวัญสำหรับคุณ — ApoRaviz Gift' },
  { path: '**', redirectTo: '' },
];
