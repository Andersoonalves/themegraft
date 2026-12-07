import { Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';

// Stock Angular Material: no class or style here knows about ThemeGraft.
@Component({
  selector: 'app-material-page',
  imports: [
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatChipsModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatSlideToggleModule,
  ],
  template: `
    <div class="grid">
      <mat-card appearance="outlined" data-testid="mat-card">
        <mat-card-header>
          <mat-card-title>Workspace plan</mat-card-title>
          <mat-card-subtitle>Billed yearly · renews on March 1</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          <p class="figure">$48,210</p>
          <mat-progress-bar mode="determinate" value="68" aria-label="Seats used" />
          <p class="note">68 of 100 seats in use</p>
          <mat-chip-set aria-label="Features">
            <mat-chip>SSO</mat-chip>
            <mat-chip>Audit log</mat-chip>
            <mat-chip>Priority support</mat-chip>
          </mat-chip-set>
        </mat-card-content>
        <mat-card-actions align="end">
          <button mat-button>Compare plans</button>
          <button mat-flat-button data-testid="mat-primary">Upgrade</button>
        </mat-card-actions>
      </mat-card>

      <mat-card appearance="outlined">
        <mat-card-header>
          <mat-card-title>Notifications</mat-card-title>
          <mat-card-subtitle>Where we reach your team</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          <div class="stack">
            <mat-form-field appearance="outline" data-testid="mat-field">
              <mat-label>Work email</mat-label>
              <input matInput type="email" placeholder="you@company.com" />
            </mat-form-field>
            <mat-slide-toggle checked data-testid="mat-toggle">Weekly digest</mat-slide-toggle>
            <mat-checkbox checked>Security alerts</mat-checkbox>
          </div>
        </mat-card-content>
        <mat-card-actions align="end">
          <button mat-stroked-button>Cancel</button>
          <button mat-flat-button class="danger">Delete workspace</button>
        </mat-card-actions>
      </mat-card>
    </div>
  `,
  styles: `
    mat-card-header {
      margin-bottom: var(--tg-space-3);
    }
    mat-card-actions {
      gap: var(--tg-space-2);
    }
    mat-form-field {
      width: 100%;
    }
    /* The one deliberate override: a destructive button uses the error role. */
    .danger {
      --mat-button-filled-container-color: var(--mat-sys-error);
      --mat-button-filled-label-text-color: var(--mat-sys-on-error);
    }
  `,
})
export class MaterialPage {}
