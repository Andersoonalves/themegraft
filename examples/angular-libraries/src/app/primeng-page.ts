import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { ProgressBarModule } from 'primeng/progressbar';
import { TagModule } from 'primeng/tag';
import { ToggleSwitchModule } from 'primeng/toggleswitch';

// Stock PrimeNG: no class or style here knows about ThemeGraft.
@Component({
  selector: 'app-primeng-page',
  imports: [
    ButtonModule,
    CardModule,
    CheckboxModule,
    FormsModule,
    InputTextModule,
    ProgressBarModule,
    TagModule,
    ToggleSwitchModule,
  ],
  template: `
    <div class="grid">
      <p-card
        header="Workspace plan"
        subheader="Billed yearly · renews on March 1"
        data-testid="p-card"
      >
        <p class="figure">$48,210</p>
        <p-progressbar [value]="68" [showValue]="false" aria-label="Seats used" />
        <p class="note">68 of 100 seats in use</p>
        <div class="row">
          <p-tag value="SSO" />
          <p-tag value="Audit log" severity="secondary" />
          <p-tag value="Active" severity="success" />
        </div>
        <ng-template #footer>
          <div class="row end">
            <p-button label="Compare plans" [text]="true" />
            <p-button label="Upgrade" data-testid="p-primary" />
          </div>
        </ng-template>
      </p-card>

      <p-card header="Notifications" subheader="Where we reach your team">
        <div class="stack">
          <label class="p-field">
            <span>Work email</span>
            <input pInputText type="email" placeholder="you@company.com" data-testid="p-input" />
          </label>
          <label class="row">
            <p-toggleswitch [(ngModel)]="digest" data-testid="p-toggle" />
            Weekly digest
          </label>
          <label class="row">
            <p-checkbox [(ngModel)]="alerts" [binary]="true" />
            Security alerts
          </label>
        </div>
        <ng-template #footer>
          <div class="row end">
            <p-button label="Cancel" severity="secondary" [outlined]="true" />
            <p-button label="Delete workspace" severity="danger" />
          </div>
        </ng-template>
      </p-card>
    </div>
  `,
})
export class PrimeNgPage {
  protected digest = true;
  protected alerts = true;
}
